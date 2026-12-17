    // Derived only, excluded from snapshots. Simulate steering, braking and
    // terrain on a copy, never the scanner, fleets, RNG or the live account.
    // Keep the remaining forecast as the active ship flies that same course.
    struct Route {
        int id=-2;
        unsigned duration=0;
        int portions=0;
    };
    mutable Route course{},preview{};

    Route estimate(int id) const {
        Route result{id};
        if(cluster.flying()){
            if(id!=-1)return {};
            result.duration=cluster.total()-cluster.elapsed;
        }else if(id>=100){
            if(ground.active() || !cluster.index(id-100))return {};
            result.duration=geography::duration(cluster.distance(id-100));
        }else if(ground.active()){
            if(id>=ground.map.size)return {};
            auto pilot=ground.ship;
            if(id>=0)pilot.plot(ground.map,SELECT,id,0,0);
            while(pilot.moving()){
                if(result.duration>=day*2)return {};
                pilot.tick();
                ++result.duration;
            }
        }else{
            if(id>=chart::portCount)return {};
            auto pilot=orbit::state;
            if(id>=0 && id!=pilot.target)orbit::approach(pilot,id,pilot.gx,pilot.gz);
            // The manual course API also accepts points a million units
            // outside the chart. Bound the work for such a request.
            constexpr unsigned limit=day*16;
            if(orbit::length(pilot.gx-pilot.x,pilot.gz-pilot.z)>limit*7.6/(60*pace::system))return {};
            while(orbit::moving(pilot)){
                if(result.duration>=limit)return {};
                result.portions+=demand(pilot,1);
                orbit::integrate(pilot,pace::system);
                ++result.duration;
            }
            return result;
        }
        result.portions=(2+hull.broken(QUARTERS))*result.duration;
        return result;
    }

    double forecast(int id,int key,const roster::Company& crew) const {
        if(id < -1)return -1;
        const auto& ship=orbit::state;
        if(id==-1){
            if(key==CAN_ASCEND)return canAscend();
            if(key==DAY_TICKS)return day;
            if(key==CLOCK_RATE)return pace::historical ? 1 : 12;
            if(key==RATION_DAYS){
                const int rate=demand(ship,crew.count);
                return bank.food && rate ? (bank.food-bank.portion/double(day))/rate : 0;
            }
            if(key==PAY_DAYS){
                const int wages=economy::daily(ship.seed,crew);
                const unsigned toNoon=day-((ticks%day+day/2)%day);
                return wages && !bank.unpaid ? bank.credits/wages+double(toNoon)/day : 0;
            }
        }
        if(key==ROUTE_RISK){
            if(cluster.flying())return -1;
            if(id<0 && ground.active() && ground.ship.target<0 && jobs.active.viaPad)
                return jobs::padRisk(*this);
            if(id<0)id=ground.active() ? ground.ship.target : ship.target;
            if(id<0 || id>=(ground.active() ? ground.map.size : chart::portCount))return -1;
            return jobs::routeRisk(*this,ground.active() ? ground.map.id(id) : chart::active.uid(TILE,id));
        }
        if(key!=DURATION && key!=FOOD_USED && key!=PAYROLL && key!=WORLD_DAY &&
           key!=WORLD_HOUR && key!=WORLD_MINUTE)return -1;
        auto& route=id==-1 ? course : preview;
        if(route.id!=id)route=estimate(id);
        if(route.id!=id || route.duration>~0u-ticks)return -1;
        const unsigned arrival=ticks+route.duration;
        switch(key){
            case DURATION:return route.duration;
            case FOOD_USED:return (bank.portion+route.portions*crew.count)/day;
            case PAYROLL:{
                // Noon belongs to the interval (now, arrival].
                const unsigned since=(ticks%day+day/2)%day;
                return (since+route.duration)/day*economy::daily(ship.seed,crew);
            }
            case WORLD_DAY:return 1+arrival/day;
            case WORLD_HOUR:return minutes(arrival)/60;
            case WORLD_MINUTE:return minutes(arrival)%60;
        }
        return -1;
    }
