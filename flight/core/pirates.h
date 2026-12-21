#pragma once
#include "hit.h"
#include "turns.h"
#include "objective_ai.h"

// One deterministic choice at a time. No private combat rules, RNG draws
// or queued commands. A reaction, loss or changed position causes a fresh
// decision on the next step. Execution goes through the normal command API.
namespace pirates {
struct Decision { int cmd, destination, skill=-1, intent=INTENT_NONE; };

namespace detail {
struct Option {
    int cell, target, hp;
    movement::Cost route;
    double probability;
    int attempts;
    bool friendlyInLine;
    bool challenge = false;
    int skill=-1;
    bool priority=false;

    bool betterThan(const Option& other) const {
        if (other.cell < 0) return true;
        if (!!attempts != !!other.attempts) return attempts != 0;
        // Prefer an actual attack this activation. A taunt never permits
        // crossing occupied cells or drawing a reaction to leave contact.
        if (challenge != other.challenge) return challenge;
        if (priority != other.priority) return priority;
        // If a move cannot lead to an action yet, approach the closest
        // usable position by real path cost, or rest if already there.
        if (!attempts && route.ap != other.route.ap) return route.ap < other.route.ap;
        if (route.threats != other.route.threats) return route.threats < other.route.threats;
        if (friendlyInLine != other.friendlyInLine) return !friendlyInLine;
        const double hits = attempts * probability, previous = other.attempts * other.probability;
        if (hits != previous) return hits > previous;
        if (hp != other.hp) return hp < other.hp;
        if (route.ap != other.route.ap) return route.ap < other.route.ap;
        return route.fatigue < other.route.fatigue;
    }
};

// Without a sighting, advance toward the opposing deployment. If contact
// never occurs (or is lost), sweep the surrounding terrain in sectors.
// This uses the formation, actor and round only, never a hidden target.
inline int patrol(const field::Board& b, int actor, unsigned round) {
    if(b.district()){
        // Sentries have individual posts. Applying their row offsets to
        // the lock can produce an off-map target. First search the lock
        // and watch post, then sweep in longer legs through the district.
        // Each sweep regroups at the post, even when contact was lost on
        // the opposite bank of a long fissure. No live enemy lookup.
        const int watch=b.patrol[0][3];
        if(round<=5)return actor<field::crew ? watch : b.entry[0];
        if((round-6)%16<10)return watch;
    }
    if (round <= 3) {
        const int rank = actor < field::crew ? field::crew : 0;
        const int row = b.entry[actor]/b.columns - b.entry[actor < field::crew ? 0 : field::crew]/b.columns;
        return b.entry[rank] + row*b.columns;
    }
    constexpr int cols[] = {-1,-1,0,1,1,1,0,-1,0};
    constexpr int rows[] = {0,-1,-1,-1,0,1,1,1,0};
    const int sector = ((round-4)/4 + 2*actor) % 9;
    return (b.rows/2+7*rows[sector])*b.columns + b.columns/2 + 10*cols[sector];
}
// These preferences only choose among actions in the actual equipment.
// The engine still checks the exact target, landing, charge and fatigue.
inline bool threatenedAlly(const field::Board& b,const turns::Schedule& s,int actor,int target){
    for(int d=0;d<b.edges();++d){
        const int c=b.adjacent(target,d);
        if(!b.inContact(c,target))continue;
        const int who=b.tiles[c].occupant;
        if(who<0 || who==actor || (who<field::crew)!=(actor<field::crew))continue;
        const auto& ally=s.people[who];
        if(!(ally.gear.actions()&itemskills::contactMask) || ally.vitals.hp*2<=ally.maxHP)return true;
    }
    return false;
}
inline int alternate(int type,const turns::Participant& victim,int distance,int ap,bool rescue){
    const auto& v=victim.vitals;
    switch(type){
        case TICK_TOUCH:return rescue ? TICK_PUSH : -1;
        case COMB_TOUCH:return v.body>=25 ? COMB_PHASE : -1;
        case FORK_TOUCH:return v.head<=v.body ? FORK_CROWN : -1;
        case CORE_TOUCH:return !victim.stunned && !victim.shielded && v.hp>35 ? CORE_LOCK : -1;
        case WHIP_TOUCH:return ap>=8 && v.hp>35 ? WHIP_FAULT : -1;
        case GLINT_PULSE:case RIPPLE_PULSE:case PRISM_PULSE:case TIDE_PULSE:case NOVA_PULSE:
            return ap<8 || distance>=5 ? type+1 : -1;
        default:return -1;
    }
}
} // namespace detail

inline Decision choose(const field::Board& board, const turns::Schedule& schedule, bool exercise = false,
                      bool trained = false, objective::Order order = {}) {
    constexpr Decision finish{END_TURN,0};
    const int actor = schedule.active();
    if ((actor < field::crew && !exercise) || !field::validUnit(actor)) return finish;
    const int from = board.positions[actor], ap = schedule.people[actor].ap;
    const int stamina = schedule.availableFatigue();
    if (!board.validCell(from) || !ap || !stamina || board.spirit[actor] == FLEEING) return finish;

    const auto& p = schedule.people[actor];
    const auto& kit = p.gear;
    if(p.tauntedBy>=0 || (order.goal>=0 && movement::controllers(board,actor,from,movement::dockControl)))
        order={};
    const int role=board.profiles[actor].role;
    const bool specialist=role || (exercise && trained);
    const int technique=itemskills::technique(role);
    const auto swap = [&](int slot) {
        return kit.reason(slot,ap,p.fatigue,schedule.statsFor(actor).stamina,p.swapAP(),p.perks.has(PERK_LIFT)) == READY;
    };
    const bool remote = !(kit.actions() & itemskills::contactMask);
    if (remote && !itemskills::spread(itemskills::first(kit.actions())) && movement::controllers(board,actor,from,movement::dockControl) &&
        (gear::spec(kit.items[BACKUP].kind).actions & itemskills::contactMask) && swap(BACKUP))
        return {EQUIP,BACKUP};
    if (!kit.charges() && kit.items[SPARE].condition && swap(SPARE)) return {EQUIP,SPARE};
    if (!kit.actions()) {
        auto other = kit;
        other.exchange(BACKUP);
        return other.actions() && swap(BACKUP) ? Decision{EQUIP,BACKUP} : finish;
    }

    if (ap < 2) return finish;
    int targets[field::slots], count = 0;
    bool opponents = false;
    for (int id = 0; id < board.extent; ++id) {
        if ((id < field::crew) == (actor < field::crew)) continue;
        const int cell = board.positions[id];
        if (cell < 0) continue;
        opponents = true;
        if (board.wide() && !(actor < field::crew ? board.tiles[cell].visible :
                              board.visibleTo(PIRATES,cell))) continue;
        targets[count++] = id;
    }
    if (!opponents && order.goal<0) return finish;
    if(order.goal>=0)count=0; // route to a known post or ally before chasing
    if((specialist || kit.role()==ROLE_GUARD) && count){
        int near=0, closest=board.cells;
        for(int i=0;i<count;++i){
            const int d=board.distance(from,board.positions[targets[i]]);
            if(board.inContact(from,board.positions[targets[i]]))++near;
            if(d<closest)closest=d;
        }
        // Close first, then protect the adjacent line. Never spend the
        // actor's only action on a stance every round while under attack.
        if(near && kit.role()==ROLE_GUARD && !p.guarding && p.tauntedBy<0 &&
           (ap<p.maxAP() || stamina>=hit::action(GUARD_WALL,p.perks).fatigue+
                                      hit::action(GUARD_TOUCH,p.perks).fatigue) &&
           hit::preview(board,actor,from,ap,stamina,&kit,&schedule,GUARD_WALL).reason==READY)
            return {ATTACK,from,GUARD_WALL};
        if(near && (near>=2 || ap<8) && !p.deflecting && p.tauntedBy<0 &&
           (kit.actions()&gear::bit(WHIP_RETURN)) &&
           hit::preview(board,actor,from,ap,stamina,&kit,&schedule,WHIP_RETURN).reason==READY)
            return {ATTACK,from,WHIP_RETURN};
        if((role==RAIDER_RELAY || role==RAIDER_PRISM || role==RAIDER_CAPTAIN || role==RAIDER_ELECTRICIAN || role==CHOIR_VOICE) &&
           !remote && closest>=3 && ap>=8 && kit.charges() && swap(BACKUP) &&
           !(gear::spec(kit.items[BACKUP].kind).actions & itemskills::contactMask))
            return {EQUIP,BACKUP};
    }
    const int kin=kit.form ? fauna::follow(board,schedule,actor) : -1;
    const bool young=kin>=0 && kit.form==WILD_YOUNG;
    const bool escort=kin>=0 && kit.form==WILD_ELDER && count &&
        !movement::controllers(board,actor,from,movement::dockControl);
    if(young || (escort && board.distance(from,board.positions[kin])>2)){
        const int to=fauna::gather(board,schedule,kin);
        if(to>=0)return {MOVE,to};
    }
    // A pollen crown closes to cloud range before settling to flower.
    // Use only known targets, and don't abandon an adjacent opponent.
    if(count && kit.form==WILD_SPECIAL && kit.species==NEEDLEBLOOM &&
       !kit.phase && p.tauntedBy<0 && ap==p.maxAP()){
        int nearest=targets[0];
        for(int i=1;i<count;++i)
            if(board.distance(from,board.positions[targets[i]])<board.distance(from,board.positions[nearest]))
                nearest=targets[i];
        const int to=fauna::gather(board,schedule,nearest,fauna::pollenRadius);
        if(to>=0)return {MOVE,to};
    }
    // A caller or an open dome stays put. The spore crown anchors at the
    // announced centre too. Nearby enemies can still be attacked.
    // When the young turn back to a live call or dome, the elder
    // defends their meeting point instead of racing ahead of them.
    const int gathering=escort ? fauna::follow(board,schedule,kin) : -1;
    const bool guardYoung=gathering>=0 && schedule.people[gathering].gear.form==WILD_SPECIAL;
    const bool planted=order.hold || young || guardYoung || (kit.phase && kit.species!=SUNCROWN);
    detail::Option best{};
    best.cell = -1;
    movement::Path path{};
    auto simulated = board;
    auto consider = [&](int cell, movement::Cost cost, bool reachable) {
        // Only occupancy changes for line, contact and obstruction checks.
        // Leave the live board, per-player visibility and previews untouched.
        simulated.tiles[simulated.positions[actor]].occupant = -1;
        simulated.tiles[cell].occupant = actor;
        simulated.positions[actor] = cell;
        for (int i = 0; i < count; ++i) {
            const int id = targets[i], target = board.positions[id];
            const int maxDistance = hit::action(FOCUSED).range + 2;
            if (board.distance(cell,target) > maxDistance) continue;
            auto p = hit::preview(simulated,actor,target,ap-cost.ap,stamina-cost.fatigue,&kit,&schedule);
            const auto& victim=schedule.people[id];
            const bool rescue=role==RAIDER_GUARD && p.reason==READY &&
                detail::threatenedAlly(simulated,schedule,actor,target);
            int skill=-1;
            const int range=board.distance(cell,target);
            const bool stance=victim.guarding || victim.deflecting;
            const bool disrupt=technique==DECK_TRIP && !victim.shielded && range>=2 &&
                (stance || (!schedule.finished(id) && victim.fatigue*3>=schedule.statsFor(id).capacity()));
            // The common preview charges the same costs on every route.
            // A haul can reach a hex outside the normal contact envelope.
            if(disrupt || (itemskills::pull(technique) && range==2) ||
               (technique==IRT_CHORD && range>=2) ||
               (technique==IRT_BASH && range==1 && !victim.stunned && !victim.shielded) ||
               (technique==MINE_CHIP && range==1 && victim.vitals.body>=30)){
                const auto other=hit::preview(simulated,actor,target,ap-cost.ap,stamina-cost.fatigue,&kit,&schedule,technique);
                if(other.reason==READY){p=other;skill=technique;}
            }
            if(skill<0 && specialist && reachable && p.reason==READY){
                const int next=detail::alternate(p.attempt.type,victim,board.distance(cell,target),ap-cost.ap,rescue);
                if(next>=0){
                    const auto other=hit::preview(simulated,actor,target,ap-cost.ap,stamina-cost.fatigue,&kit,&schedule,next);
                    if(other.reason==READY){p=other;skill=next;}
                }
            }
            if (p.reason != READY && p.reason != NO_AP && p.reason != TIRED) continue;
            // Rate the entire footprint using only known opponents,
            // including the loss of power and the individual cover checks.
            // Never commit a sector containing a friendly figure.
            double odds=p.attempt.compute(simulated).probability();
            if(itemskills::spread(p.attempt.type)){
                auto evaluate=[&](const hit::Preview& candidate){
                    double total=0;
                    for(int j=0;j<board.extent;++j){
                        if(j==actor || simulated.positions[j]<0)continue;
                        const bool ally=(j<field::crew)==(actor<field::crew);
                        if(!ally){
                            bool seen=false;
                            for(int t=0;t<count;++t)if(targets[t]==j)seen=true;
                            if(!seen)continue;
                        }
                        hit::Attempt ray;
                        if(!hit::sectorRay(simulated,schedule,candidate.attempt,simulated.positions[j],ray))continue;
                        if(ally)return -1.;
                        const auto e=damage::effect(ray.type,ray.distance(simulated));
                        total+=ray.compute(simulated).probability()*e.power*(e.low+e.high)/8000.;
                    }
                    return total;
                };
                odds=evaluate(p);
                if(p.attempt.type==BEAM_ARC){
                    const auto narrow=hit::preview(simulated,actor,target,ap-cost.ap,stamina-cost.fatigue,&kit,&schedule,BEAM_LANE);
                    if(narrow.reason==READY){
                        const auto score=evaluate(narrow);
                        if(score>odds){odds=score;p=narrow;}
                    }
                }
                if(odds<=0)continue;
                skill=p.attempt.type;
            }
            int attempts = 0;
            if (reachable && p.reason == READY) {
                const auto action = hit::action(p.attempt.type,board.profiles[actor].perks);
                const int actions = (ap-cost.ap) / action.ap;
                const int effort = (stamina-cost.fatigue) / action.fatigue;
                attempts = actions < effort ? actions : effort;
                if (itemskills::ranged(p.attempt.type) && attempts > kit.charges()) attempts = kit.charges();
            }
            bool friendly = false;
            for (int j = 0; j < p.cover.count; ++j) {
                const int who = simulated.tiles[p.cover.obstacles[j]].occupant;
                if (who >= 0 && (who < field::crew) == (actor < field::crew)) friendly = true;
            }
            const bool challenge = attempts && id == schedule.people[actor].tauntedBy && !cost.threats;
            // These are AI preferences only. The action still has the
            // exact chance and cost from the shared hit preview above.
            double priority = victim.perks.has(PERK_RALLY) ? 1.33 : 1.;
            if(skill==IRT_CHORD){
                // Favour clusters. Count only occupied cells in actual sight.
                priority*=2.6;
                for(int d=0;d<6;++d){
                    int c=board.adjacent(target,d);
                    if(!board.inContact(target,c) || !board.visibleTo(PIRATES,c))continue;
                    int other=board.tiles[c].occupant;
                    if(other>=0 && other<field::crew)priority*=1.75;
                }
            }
            if(skill==IRT_SNARE)priority*=stance || !(victim.gear.actions()&itemskills::contactMask) ? 5. : 3.2;
            if(skill==IRT_BASH)priority*=!schedule.finished(id) ? 3.5 : 2.4;
            if(skill==MINE_CHIP)priority*=victim.vitals.body>=60 ? 3.2 : 2.3;
            if(skill==PORT_HAUL)priority*=stance || !(victim.gear.actions()&itemskills::contactMask) ? 3.2 : 1.8;
            if(skill==DECK_TRIP)priority*=stance ? 4.0 : 2.2;
            if(p.attempt.type==PIKE_REACH && range==2){
                priority*=1.35;
                if(simulated.tiles[p.attempt.via].occupant>=0)priority*=1.25;
            }
            if(p.attempt.type==GUARD_TOUCH && detail::threatenedAlly(simulated,schedule,actor,target))
                priority*=1.5;
            if(role==RAIDER_GUARD && rescue)priority*=3.2;
            if(role==RAIDER_FLANK){
                // Seek an outside hex next to a ranged operator, avoiding
                // extra control zones. No lookup of unseen crew positions.
                if(!(victim.gear.actions()&itemskills::contactMask))priority*=1.8;
                if(movement::controllers(simulated,actor,cell,movement::dockControl)<=1)priority*=1.3;
                if(cell/board.columns!=target/board.columns)priority*=1.2;
            }
            if(role==RAIDER_RELAY && itemskills::ranged(p.attempt.type))priority*=range>=4 ? 1.65 : range==3 ? 1.1 : .58;
            if(role==RAIDER_PRISM && remote)priority*=!p.cover.count ? 1.55 : .8;
            if(role==RAIDER_CAPTAIN && victim.vitals.hp*2<=victim.maxHP)priority*=2.0;
            if(role==RAIDER_SENTRY && cell==from)priority*=1.6;
            if(board.upper(cell) && itemskills::ranged(p.attempt.type))priority*=1.35;
            if(role==RAIDER_BREAKER && skill==CORE_LOCK && !schedule.finished(id))priority*=1.8;
            if(role==RAIDER_ECHO && victim.injuries.mask)priority*=1.6;
            if (kit.species == SPARKPAW) {
                // Close in together and favour an already weakened target.
                priority = (p.attempt.adjacent > 1 ? 1.5 : 1.) *
                           (2*victim.vitals.hp <= victim.maxHP ? 1.4 : 1.);
            } else if (kit.species == SHELLBACK) {
                // Hold a line. Avoid spending another move to change prey.
                priority = cell == from ? 1.65 : 1.;
            } else if (kit.species == SUNCROWN) {
                // Pick out targets in the open and seek the upper terrace.
                priority=(p.cover.count ? .75 : 1.5)*(board.tiles[cell].level>board.tiles[target].level ? 1.5 : 1.);
            } else if (kit.species == NEEDLEBLOOM) {
                // Preserve distance while any volleys remain. If engaged,
                // roots still work without retreating through a reaction.
                priority = !itemskills::ranged(p.attempt.type) ? 1. : board.distance(cell,target)>=4 ? 1.6 : 1.25;
            }
            if(kit.form==WILD_ELDER && kin>=0){
                const int child=board.positions[kin];
                if(board.distance(child,target)==1)priority*=2.6;
                if(board.distance(child,cell)<=2)priority*=1.6;
            }
            const detail::Option option{cell,target,victim.vitals.hp,cost,
                odds*priority,attempts,friendly,challenge,skill,id==order.priority};
            if (option.betterThan(best)) best = option;
        }
    };
    consider(from,{},true);
    const auto intent=[&](){return order.priority<0 || best.priority ? order.intent : INTENT_NONE;};
    const auto attack=[&](){return best.attempts ? Decision{ATTACK,best.target,best.skill,intent()} : finish;};
    if(planted)return attack();
    // Holding a viable position costs nothing. Do not search the field
    // again when neither action fits the remaining allowance anywhere.
    auto fits = [&](hit::Action action) { return action.ap <= ap && action.fatigue <= stamina; };
    if (best.cell == from) {
        bool usable = false;
        for (int type=0; type<ACTION_COUNT; ++type)
            if ((kit.actions() & gear::bit(type)) && fits(hit::action(type,p.perks))) usable = true;
        if (!usable) return finish;
    }
    const movement::detail::Routes routes(board,actor);
    const auto plan = [&](int to) {
        return movement::preview(path,board,actor,to,ap,stamina,movement::dockControl,&routes);
    };
    int waypoint = order.goal>=0 ? order.goal : count ? -1 : detail::patrol(board,actor,schedule.round);
    if(!count && order.goal<0 && role==RAIDER_FLANK && schedule.round<=2){
        const int flank=waypoint+board.columns*(from/board.columns<=board.entry[field::crew]/board.columns ? -3 : 3);
        if(!board.district() || board.validCell(flank))waypoint=flank;
    }
    // A neighbouring office directly below the target isn't the post.
    // Prefer the correct floor, then the shortest real route as usual.
    auto proximity=[&](int id){
        const int d=board.distance(id,waypoint);
        return board.tower() ? d+board.columns*field::absInt(board.storey(id)-board.storey(waypoint)) : d;
    };
    int closest = count ? 0 : proximity(from);
    for (int cell = 0; cell < board.cells; ++cell) {
        if (!board.vacant(cell)) continue;
        const auto& node = routes.nodes[cell];
        if (node.parent < 0 || (best.attempts && node.cost.ap > ap)) continue;
        if (!count) {
            const int d = proximity(cell);
            if (d < closest || (d == closest && node.cost.ap < best.route.ap)) {
                best.cell = cell;
                best.route = node.cost;
                closest = d;
            }
            continue;
        }
        if (node.cost.ap > ap) {
            if (order.priority>=0 || best.cell < 0 || node.cost.ap <= best.route.ap) consider(cell,node.cost,false);
            continue;
        }
        const bool reached = plan(cell);
        if (!path.steps || (!reached && best.attempts)) continue;
        consider(cell,path.costs[0],reached);
    }
    if (best.cell < 0) return finish;
    if (best.cell == from) return attack();
    const bool scouting=exercise && board.district() && actor<field::crew;
    if (plan(best.cell) && !scouting) return {MOVE,best.cell,-1,intent()};

    // The destination is for a later turn. Revalidate the affordable
    // prefix as a command in its own right. Never force a blocked step.
    int dest = -1;
    movement::Cost spent{};
    for (int i = 1; i <= path.steps; ++i) {
        // A crew exercise has to look around a corner before ordering
        // the next step too. Commit the known prefix and reconsider.
        if (scouting && !board.explored(path.cells[i])) break;
        spent = spent + path.costs[i];
        if (spent.ap > ap || spent.fatigue > stamina) break;
        if (board.vacant(path.cells[i])) dest = path.cells[i];
    }
    if (dest >= 0 && plan(dest)) return {MOVE,dest,-1,intent()};
    return finish;
}
} // namespace pirates
