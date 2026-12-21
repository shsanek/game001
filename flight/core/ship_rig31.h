#pragma once
#include "naval_api.h"
#include "ship_power_api.h"

namespace ship_power31 {
constexpr bool slot(int i){return unsigned(i)<PW_SLOTS;}
constexpr bool group(int i){return unsigned(i)<NAV_GROUPS;}
constexpr bool gun(int i){return i>=PW_GUN_BOW && i<=PW_GUN_LEFT;}
constexpr bool beam(int i){return i==NAV_RIGHT || i==NAV_LEFT;}
constexpr bool irt(int kind){return kind==NAV_NEEDLE || kind==NAV_MANTLE;}

// Yard prices in credits for class II, one mount. Fittings
// on the broadsides contain two mounts. The Irt have no purchase quote.
struct Model {const char *name,*maker; int price;};
constexpr Model catalog[]={
    {"Маршевый привод ФД-1","yard",420},
    {"Судовой реактор ЭР-1","north",550},
    {"Аккумуляторная батарея ЭБ-2","north",220},
    {"Импульсный конденсатор ЭК-3","north",280},
    {"Секторный щит ГП-1","seal",480},
    {"Модуль маскировки МТ-2","repair",600},
    {"Кинетическая батарея БК-1","kiln",160},
    {"Импульсная батарея КБ-2","north",210},
    {"Маневровые двигатели ФМ-2","yard",300},
    {"Парус тяги «Взмах»","nest",0},
    {"Сердечник «Гул»","nest",0},
    {"Накопитель «Спираль»","nest",0},
    {"Импульсное кольцо «Всплеск»","nest",0},
    {"Защитная мембрана «Свод»","nest",0},
    {"Глушитель «Отлив»","nest",0},
    {"Метательная дуга «Шип»","choir",0},
    {"Боевой резонатор «Раскат»","choir",0},
    {"Поворотные сопла «Крыло»","nest",0}
};
static_assert(sizeof(catalog)/sizeof(*catalog)==PW_MODELS);
static_assert(PW_GUN_BOW+NAV_GROUPS==PW_MANEUVER && PW_MANEUVER+1==PW_SLOTS);
static_assert(PW_MANEUVER==10); // Legacy slot count in records 64 and 66.
static_assert(PW_FM2<16); // Four bits in the campaign's human fitting word.

// Grade (1..3) denotes the size of the installation, independently of
// the generation in the manufacturer's model name. A wrecked fitting
// still occupies its slot. Only the yard replaces it, never a battle.
struct Fitting {
    int model=PW_FD1,grade=2;
    double condition=100;
    double scale()const{return !grade ? 0 : grade==1 ? .86 : grade==3 ? 1.18 : 1;}
    double efficiency()const{return condition>0 ? .45+.0055*condition : 0;}
    int price(int id)const{
        if(!grade)return 0;
        int base=catalog[model].price * (beam(id-PW_GUN_BOW) ? 2 : 1);
        return base*(grade==1 ? 7 : grade==3 ? 15 : 10)/10;
    }
    int repair(int id)const{return int(__builtin_ceil(price(id)*(100-condition)/250));}
    // 40% for an intact fitting, less the exact repair bill. Fixing an
    // item solely to trade it in never creates credits.
    int tradeIn(int id)const{return (price(id)*2+4)/5-repair(id);}
};

struct Rig {
    int kind=NAV_VESPER;
    Fitting part[PW_SLOTS]{};

    bool accepts(int id,const Fitting& f)const{
        // Only the removable MT-2 has an empty state. A broken installed
        // unit retains its grade, model, repair bill and resale value.
        if(!f.grade)return unsigned(kind)<NAV_NEEDLE && id==PW_CLOAK && f.model==PW_MT2 && f.condition==0;
        if(unsigned(kind)>=NAV_HULLS || !slot(id) || unsigned(f.model)>=PW_MODELS ||
           !(f.condition>=0 && f.condition<=100) || f.grade<1 || f.grade>3)return false;
        if(f.grade==3 && (kind==NAV_SWIFT || kind==NAV_NEEDLE ||
            id==PW_GUN_BOW || id==PW_GUN_STERN))return false;
        const int design=f.model-(irt(kind) ? PW_IRT_DRIVE : 0);
        if(id==PW_MANEUVER)return design==PW_FM2;
        return gun(id) ? design==PW_BK1 || design==PW_KB2 : design==id;
    }
    bool replace(int id,const Fitting& f){
        if(!accepts(id,f))return false;
        part[id]=f;
        return true;
    }
    bool valid()const{
        for(int i=0;i<PW_SLOTS;++i)if(!accepts(i,part[i]))return false;
        return true;
    }
    static constexpr Rig standard(int hull){
        constexpr int grades[NAV_HULLS][PW_SLOTS]={
            {2,2,2,2,2,2,2,2,2,2,2}, // Vesper
            {2,1,1,1,1,2,1,1,1,1,2}, // Swift
            {3,3,3,2,3,1,1,2,1,2,3}, // Argos
            {2,2,1,2,1,2,1,1,1,1,2}, // Needle
            {3,3,2,3,3,2,2,3,2,3,3}  // Mantle
        };
        Rig r;
        r.kind=hull;
        if(unsigned(hull)>=NAV_HULLS)return r;
        for(int i=0;i<PW_SLOTS;++i){
            int design=i==PW_MANEUVER ? PW_FM2 : i;
            if(gun(i)){
                const int g=i-PW_GUN_BOW;
                const bool reverse=irt(hull) || hull==NAV_SWIFT;
                design=((g==NAV_RIGHT || g==NAV_STERN)!=reverse) ? PW_KB2 : PW_BK1;
            }
            r.part[i]={design+(irt(hull) ? PW_IRT_DRIVE : 0),grades[hull][i],100};
        }
        return r;
    }
};

struct Boost {
    double cost,wear,time,wait,gain;
};
// One discharge from the capacitor and a permanent condition loss at
// activation. Cooling starts at the end of the boost, in simulation time.
constexpr Boost boosts[]={
    {8,4,4,12,1.35}, // drive response
    {6,5,6,16,1.48}, // reactor output
    {5,3,6,12,1.70}, // battery discharge
    {5,3,4,10,1.55}, // capacitor discharge and recharge
    {7,4,5,14,1.65}, // shield recovery
    {6,3,8,16,1.50}, // closer approach and lower heat
    {5,4,5,12,1.42}, // bow
    {8,4,5,12,1.42}, // starboard
    {5,4,5,12,1.42}, // stern
    {8,4,5,12,1.42}, // port
    {4,3,3,10,1.60}  // maneuvering thrusters
};
static_assert(sizeof(boosts)/sizeof(*boosts)==PW_SLOTS);
} // namespace ship_power31
