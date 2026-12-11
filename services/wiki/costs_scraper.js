const fs = require("fs");
const Aliases = require("../../aliases");
// these are the same objects every other module gets when it imports these jsons (module cache),
// so changing them in place makes a reload visible to the whole bot without a restart
const costs = require("../../jsons/costs.json");
const paragonCosts = require("../../jsons/paragon_costs.json");

async function scrapeCosts() {
    // NOTE: currently as of writing there are "only" 412 upgrades, but if NK keeps adding more and more towers we may need to make 2 requests
    const URL =
        "https://www.bloonswiki.com/api.php?action=cargoquery&tables=btd6_upgrades&fields=tower,path,tier,cost&format=json&limit=500";
    let response = await fetch(URL);

    if (!response.ok) return console.warn("tower upgrade cost scraping failed");

    const rawJson = await response.json();
    const upgrades = rawJson.cargoquery;

    const newParagonCosts = {};
    const paths = {
        1: "top_path",
        2: "middle_path",
        3: "bottom_path",
    };
    upgrades.forEach((upgrade) => {
        const obj = upgrade.title;
        const towerName = Aliases.toAliasNormalForm(obj.tower);
        if (!costs[towerName]) costs[towerName] = {};
        if (!costs[towerName].upgrades) {
            costs[towerName].upgrades = {
                "top_path": {},
                "middle_path": {},
                "bottom_path": {},
            };
        }
        // paragon
        if (obj.path == -1 && obj.tier == 6) {
            newParagonCosts[towerName] = parseInt(obj.cost);
            return;
        }
        const path = paths[parseInt(obj.path)];
        costs[towerName].upgrades[path][obj.tier] = parseInt(obj.cost);
    });
    // swap the paragon costs in place, dropping paragons the wiki no longer lists
    for (const tower of Object.keys(paragonCosts)) delete paragonCosts[tower];
    Object.assign(paragonCosts, newParagonCosts);

    // for whatever reason fs operates at the base on our directory
    fs.writeFileSync("./jsons/costs.json", JSON.stringify(costs, null, 4));
    fs.writeFileSync("./jsons/paragon_costs.json", JSON.stringify(paragonCosts, null, 4));
}

// async function scrapeParagonCosts() {
//     // const response = await fetch("https://www.bloonswiki.com/api.php?action=cargoquery&tables=btd6_paragons&fields=tower,name,cost,icon&format=json");
//     const response = await fetch(
//         "https://www.bloonswiki.com/api.php?action=cargoquery&tables=btd6_paragons&fields=tower,cost&format=json",
//     );
//     if (!response.ok) return console.warn("paragon cost scraping failed");
//     const rawJson = await response.json();
//     const paragons = rawJson?.cargoquery;
//     let paragonCosts = JSON.parse(fs.readFileSync("./jsons/paragon_costs.json"));
//     paragons.forEach((paragon) => {
//         paragon = paragon.title;
//         paragonCosts[Aliases.toAliasNormalForm(paragon.tower)] = parseInt(paragon.cost);
//     });
//     fs.writeFileSync("./jsons/paragon_costs.json", JSON.stringify(paragonCosts, null, 4));

//     // https://www.bloonswiki.com/api.php?action=query&prop=imageinfo&format=json&titles=File:BTD6%20BombShooter%20BombParagonIcon.png&iiprop=url
// }

module.exports = {
    scrapeCosts,
};
