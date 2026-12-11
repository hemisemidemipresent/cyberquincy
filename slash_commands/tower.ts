import {
    ActionRowBuilder,
    AutocompleteInteraction,
    ButtonBuilder,
    ButtonStyle,
    ChatInputCommandInteraction,
    ComponentType,
    EmbedBuilder,
    MessageFlags,
    SlashCommandBuilder,
    SlashCommandStringOption,
} from "discord.js";

import FuzzySet from "fuzzyset.js";

import Aliases from "../aliases";
import * as Towers from "../helpers/towers";
import * as Bloonology from "../helpers/bloonology";

import pageNames from "../jsons/tower_pages.json";

import { scrapeCosts } from "../services/wiki/costs_scraper";
import { scrapePages } from "../services/wiki/tower_page_scraper.js";

import { discord, footer } from "../aliases/misc.json";
import Colors from "../helpers/colors";

const { red, cyber } = Colors;

const towerOption = new SlashCommandStringOption()
    .setName("tower")
    .setDescription("The tower you are finding information for")
    .setRequired(true)
    .setAutocomplete(true);
// oh my god there are 26 towers but only 25 options in a string input, we need to do autocomplete...
// Towers.allTowers().forEach((tower, index) => {
    // towerOption.addChoices({ name: Aliases.toIndexNormalForm(tower), value: tower });
// });

const reloadOption = new SlashCommandStringOption()
    .setName("reload")
    .setDescription("Do you need to reload prices from the wiki but for a much slower runtime?")
    .setRequired(false)
    .addChoices({ name: "Yes", value: "yes" });

const builder = new SlashCommandBuilder()
    .setName("tower")
    .setDescription("Find information for each tower")
    .addStringOption(towerOption)
    .addStringOption((option) =>
        option
            .setName("tower_path")
            .setDescription("The tower path that you want the information for")
            .setRequired(true),
    )
    .addBooleanOption((option) =>
        option.setName("battles2").setDescription("Is this for battles 2?").setRequired(false),
    )
    .addStringOption(reloadOption);

function validateInput(interaction: ChatInputCommandInteraction): EmbedBuilder | undefined {
    const towerInput = interaction.options.getString("tower");
    if (!Aliases.lookup(towerInput, "tower")) {
        return new EmbedBuilder()
            .setTitle("Invalid tower specified!")
            .setDescription(
                `${towerInput} is not a valid tower name`,
            )
            .setColor(red);
    }
    const towerPath = parseTowerPath(interaction);
    if (!towerPath || isNaN(Number(towerPath)) || !Towers.isValidUpgradeSet(towerPath)) {
        return new EmbedBuilder()
            .setTitle("Invalid tower path!")
            .setDescription(
                `## What is a tower path?
                - It is a three-digit number like \`010\`, \`052\`, \`014\` or even \`000\`.
                - the first digit represents the number of upgrades applied on the top path
                - the second digit represents the number of upgrades applied on the middle path
                - the third digit represents the number of upgrades on the bottom path
                - So in this image, the tower path would be \`015\`:`,
            )
            .setImage("https://i.imgur.com/ePWcSnu.png")
            .setColor(red);
    }


}

function parseTowerPath(interaction: ChatInputCommandInteraction): string | undefined {
    const tp = interaction.options.getString("tower_path")?.toLowerCase();
    if (tp == "base") return "000";
    else return tp;
}

// the function that creates the embed for bloonology that will get sent
async function embedBloonology(towerName: string, upgrade: string, isB2: boolean): Promise<EmbedBuilder> {
    const [path, tier] = Towers.pathTierFromUpgradeSet(upgrade);

    let version: string | undefined;
    let data: string;
    try {
        if (towerName == "skywarden" || towerName == "bloonscrapper") {
            data = `[no bloonology data for ${towerName} yet]`;
        } else {
            ({ version, data } = await Bloonology.towerUpgradeToFullBloonology(towerName, upgrade, isB2));
        }
        let pageName = tier == 0 ? pageNames[towerName].pageName : pageNames[towerName].upgrades[path][tier];
        data = `## [Bloons Wiki Link](${encodeURI("https://www.bloonswiki.com/" + pageName)})\n` + data;
    } catch (e) {
        console.error(`Error fetching bloonology for ${towerName} ${upgrade}: ${e}`);
        return new EmbedBuilder().setColor(red).setTitle("Something went wrong while fetching the data");
    }

    const formattedUpgrade = upgrade.split("").join("-");
    const formattedTowerName = Aliases.toIndexNormalForm(towerName);

    let title: string;
    if (tier == 0) {
        title = `${formattedTowerName} (${formattedUpgrade})`;
    } else {
        const upgradeName = Towers.towerUpgradeFromTowerAndPathAndTier(towerName, path, tier);
        title = `${upgradeName} (${formattedUpgrade} ${formattedTowerName})`;
    }
    if (isB2) title += " (battles2)";
    if (version) title += ` (v${version})`;

    let cost = "";
    let totalCost = "";
    if (!isB2) {
        const easyCost = Towers.costOfTowerUpgrade(towerName, upgrade, "easy");
        const mediumCost = Towers.costOfTowerUpgrade(towerName, upgrade, "medium");
        const hardCost = Towers.costOfTowerUpgrade(towerName, upgrade, "hard");
        const impopCost = Towers.costOfTowerUpgrade(towerName, upgrade, "impoppable");
        cost = `${easyCost} - easy\n${mediumCost} - medium\n${hardCost} - hard\n${impopCost} - impoppable\n`;

        const easyTotalCost = Towers.costOfTowerUpgradeSet(towerName, upgrade, "easy");
        const mediumTotalCost = Towers.costOfTowerUpgradeSet(towerName, upgrade, "medium");
        const hardTotalCost = Towers.costOfTowerUpgradeSet(towerName, upgrade, "hard");
        const impopTotalCost = Towers.costOfTowerUpgradeSet(towerName, upgrade, "impoppable");
        totalCost = `${easyTotalCost} - easy\n${mediumTotalCost} - medium\n${hardTotalCost} - hard\n${impopTotalCost} - impoppable\n`;
    }
    if (isB2) {
        cost = `${Towers.costOfTowerUpgrade(towerName, upgrade, "medium", 0, null, isB2)} - battles2\n`;
        totalCost = `${Towers.costOfTowerUpgradeSet(towerName, upgrade, "medium", 0, null, isB2)} - battles2\n`;
    }

    let embed = new EmbedBuilder()
        .setTitle(title)
        .setDescription(data)
        .addFields([
            {
                name: "cost",
                value: cost,
                inline: true,
            },
            {
                name: "total cost",
                value: totalCost,
                inline: true,
            },
            { name: "Something here is wrong?", value: `please report them [here](${discord})` },
        ])
        .setFooter({ text: footer })
        .setColor(cyber);
    return embed;
}

async function embedBloonologySummary(towerName: string, isB2: boolean): Promise<EmbedBuilder> {
    const tierUpgrades = [
        "100", "010", "001",
        "200", "020", "002",
        "300", "030", "003",
        "400", "040", "004",
        "500", "050", "005"
    ];

    let data;
    try {
        ({ data } = await Bloonology.towerUpgradesToSplitBloonology(towerName, ["000", ...tierUpgrades], isB2, true));
    } catch (e) {
        console.error(`Error fetching bloonology for ${towerName}: ${e}`);
        return new EmbedBuilder().setColor(red).setTitle("Something went wrong while fetching the data");
    }

    const headers = tierUpgrades.map((u) => {
        const [path, tier] = Towers.pathTierFromUpgradeSet(u);
        const upgradeName = Towers.towerUpgradeFromTowerAndPathAndTier(towerName, path, tier);
        return `${upgradeName} (${u})`;
    });

    const title = Aliases.toIndexNormalForm(towerName) + " Summary";

    const embed = new EmbedBuilder().setTitle(title).setFooter({ text: footer }).setColor(cyber);

    embed.addFields([
        {
            name: `Base Stats`,
            value: data["000"].description,
        },
    ]);

    headers.forEach((header, idx) => embed.addFields([{ name: header, value: data[tierUpgrades[idx]].tierChange, inline: true }]));

    return embed;
}

export async function execute(interaction: ChatInputCommandInteraction) {
    const validationFailure = validateInput(interaction);
    if (validationFailure)
        return await interaction.reply({
            embeds: [
                validationFailure
            ],
            flags: MessageFlags.Ephemeral,
        });

    const tower = Aliases.lookup(interaction.options.getString("tower"), "tower"); // validated above


    const towerPath = parseTowerPath(interaction);
    const isB2 = interaction.options.getBoolean("battles2") || false;

    const forceReload = interaction.options.getString("reload") ? true : false;
    if (forceReload) {
        await interaction.deferReply();
        await scrapeCosts();
        await scrapePages();
    }

    let embed = await embedBloonology(tower, towerPath, isB2);

    const summaryBtn = new ButtonBuilder()
        .setCustomId("summary")
        .setLabel("See summary of all upgrades")
        .setStyle(ButtonStyle.Primary);

    const payload = { embeds: [embed], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(summaryBtn)] };
    // the reload option defers the reply before scraping, and a deferred interaction can't be replied to again
    if (interaction.deferred) await interaction.editReply(payload);
    else await interaction.reply(payload);

    // collector filter
    const filter = (selection) => {
        // Ensure user clicking button is same as the user that started the interaction
        if (selection.user.id !== interaction.user.id) return false;
        // Ensure that the button press corresponds with this interaction and wasn't a button press on the previous interaction
        if (selection.message.interaction.id !== interaction.id) return false;
        return true;
    };

    const collector = interaction.channel.createMessageComponentCollector({
        filter,
        componentType: ComponentType.Button,
        time: 60000,
    });

    collector.on("collect", async (buttonInteraction) => {
        collector.stop();
        buttonInteraction.deferUpdate();

        if (buttonInteraction.customId === "summary") {
            let summaryEmbed = await embedBloonologySummary(tower, isB2);
            await interaction.editReply({
                embeds: [summaryEmbed],
                components: [],
            });
        }
    });

    collector.on("end", async (collected) => {
        if (collected.size === 0)
            await interaction.editReply({
                embeds: [embed],
                components: [],
            });
    });
}

export async function onAutocomplete(interaction: AutocompleteInteraction) {
    const value = interaction.options.getFocused(); // the value the user has typed into the tower field so far

    let allTowers = Towers.allTowers();
    let allTowerNames = allTowers.map(towerName => Aliases.toIndexNormalForm(towerName));

    let fs = FuzzySet(allTowerNames);
    let values = fs.get(value, null, 0.2);

    let responseArr = [];
    if (value == "" || !values)
        responseArr = allTowerNames
            .slice(0, 25) // discord only allows 25 options at a time
            .map((towerName) => {
                const index = allTowerNames.indexOf(towerName);
                return { name: towerName, value: allTowers[index] }; // cant inline because we are returning an object :(
            });
    else
        values.forEach((value, i) => {
            if (i >= 25) return;
            const towerName = value[1];
            const index = allTowerNames.indexOf(towerName);
            responseArr.push({ name: towerName, value: allTowers[index] });
        });

    await interaction.respond(responseArr);
}

export { builder as data };
