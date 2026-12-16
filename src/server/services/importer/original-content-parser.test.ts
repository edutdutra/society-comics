import { describe, expect, it } from "vitest";
import { OriginalContentParser } from "@/server/services/importer/original-content-parser";

/** Issues de uma Series: `issues("Batman", 2016, "45", "46")`. */
function issues(title: string, startYear: number | null, ...numbers: string[]) {
  return numbers.map((number) => ({ title, startYear, number }));
}

/** Números de `from` a `to`, como texto. */
function range(from: number, to: number): string[] {
  return Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
}

describe("OriginalContentParser.parse", () => {
  it.each([
    {
      input: "Batman (2016) 45-50",
      candidates: issues("Batman", 2016, ...range(45, 50)),
    },
    {
      input: "Batman (2016) 61-63, 66-69",
      candidates: issues("Batman", 2016, ...range(61, 63), ...range(66, 69)),
    },
    {
      input: "Batgirl (2000) 24/27",
      candidates: issues("Batgirl", 2000, "24", "27"),
    },
    {
      input: "Teen Titans Go! (2013) 7 e 8",
      candidates: issues("Teen Titans Go!", 2013, "7", "8"),
    },
    {
      input: "Starman (1994) #17-19",
      candidates: issues("Starman", 1994, "17", "18", "19"),
    },
    {
      input: "Batman (2016) #1, #3-4",
      candidates: issues("Batman", 2016, "1", "3", "4"),
    },
    {
      input: "Batman (2016) 007, 099999999999999999999",
      candidates: issues("Batman", 2016, "7", "99999999999999999999"),
    },
    {
      input: "Showcase 95 (1995) 12",
      candidates: issues("Showcase 95", 1995, "12"),
    },
    {
      input: "Waller vs. Wildstorm #1-4",
      candidates: issues("Waller vs. Wildstorm", null, ...range(1, 4)),
    },
    {
      input: "Nightwing Annual 2025",
      candidates: issues("Nightwing Annual", null, "2025"),
    },
    {
      input: "Detective Comics Annual (2012) 1",
      candidates: issues("Detective Comics Annual", 2012, "1"),
    },
    {
      input: "Batman/Superman: World’s Finest (2022) 49",
      candidates: issues("Batman/Superman: World's Finest", 2022, "49"),
    },
    {
      input: "Batman: The World",
      candidates: [
        { title: "Batman: The World", startYear: null, number: null },
      ],
    },
    {
      input: "Batman (2016) 45; DC Nation (2018) 0",
      candidates: [
        ...issues("Batman", 2016, "45"),
        ...issues("DC Nation", 2018, "0"),
      ],
    },
    {
      input: "Detective Comics (1938) 766-767/769-770; Batgirl (2000) 24/27",
      candidates: [
        ...issues("Detective Comics", 1938, "766", "767", "769", "770"),
        ...issues("Batgirl", 2000, "24", "27"),
      ],
    },
    {
      input: "Batman (2016) 151, Detective Comics (2016) 1082 (I) E 1083 (I)",
      candidates: [
        ...issues("Batman", 2016, "151"),
        ...issues("Detective Comics", 2016, "1082", "1083"),
      ],
    },
    {
      input: "Wonder Woman (2016) 770 (II)-779 (II)",
      candidates: issues("Wonder Woman", 2016, ...range(770, 779)),
    },
    {
      input: "Green Lantern (2023) 32-33/600 (II,III)",
      candidates: issues("Green Lantern", 2023, "32", "33", "600"),
    },
    {
      input: "Batwoman/Supergirl: World's Finest (2019) 1 (II-III)",
      candidates: issues("Batwoman/Supergirl: World's Finest", 2019, "1"),
    },
    {
      input: "Zatanna (2025) 1 (I), (III)",
      candidates: issues("Zatanna", 2025, "1"),
    },
    {
      input: "Nightwing (2016) 125-129; Nightwing Annual 2025",
      candidates: [
        ...issues("Nightwing", 2016, ...range(125, 129)),
        ...issues("Nightwing Annual", null, "2025"),
      ],
    },
    {
      input: "Infinity, Inc. 18-19;, Infinity, Inc. Annual 1",
      candidates: [
        ...issues("Infinity, Inc.", null, "18", "19"),
        ...issues("Infinity, Inc. Annual", null, "1"),
      ],
    },
    {
      input: "Batman and Robin (2011) 1",
      candidates: issues("Batman and Robin", 2011, "1"),
    },
    {
      input: "<p><i>Nightwing (2019) 84</i></p><span><i>-86</i></span>",
      candidates: issues("Nightwing", 2019, "84", "85", "86"),
    },
    {
      input: "(Action Comics (1938) 686; Superman (1987) 21)",
      candidates: [
        ...issues("Action Comics", 1938, "686"),
        ...issues("Superman", 1987, "21"),
      ],
    },
    {
      input: "<p>Batman&nbsp;(2016) 1–2.</p>",
      candidates: issues("Batman", 2016, "1", "2"),
    },
  ])("$input", ({ input, candidates }) => {
    expect(OriginalContentParser.parse(input)).toMatchObject({
      candidates,
      unparsed: [],
    });
  });

  it.each([
    {
      input: "Wayne Family Adventures TPB 1",
      candidates: [],
      unparsed: ["Wayne Family Adventures TPB 1"],
    },
    {
      input: "Batman (2016) 1; Batman Vol. 3",
      candidates: issues("Batman", 2016, "1"),
      unparsed: ["Batman Vol. 3"],
    },
    {
      input: "Batman (2016) 50-10",
      candidates: [],
      unparsed: ["Batman (2016) 50-10"],
    },
    {
      input: "Batman (2016) 1-301",
      candidates: [],
      unparsed: ["Batman (2016) 1-301"],
    },
    {
      input: "Batman (2016; Superman (1987) 21",
      candidates: issues("Superman", 1987, "21"),
      unparsed: ["Batman (2016"],
    },
    { input: "", candidates: [], unparsed: [] },
  ])("não interpreta: $input", ({ input, candidates, unparsed }) => {
    expect(OriginalContentParser.parse(input)).toMatchObject({
      candidates,
      unparsed,
    });
  });

  it("guarda o texto sem HTML", () => {
    expect(
      OriginalContentParser.parse("<p>Batman (2016) 1</p><p>Robin (2021) 2</p>")
        .text,
    ).toBe("Batman (2016) 1\nRobin (2021) 2");
  });

  it("não tem texto nem Issues quando a fonte não entregou o conteúdo", () => {
    expect(OriginalContentParser.parse(undefined)).toEqual({
      text: null,
      candidates: [],
      unparsed: [],
    });
  });
});

describe("OriginalContentParser.seriesKey", () => {
  it.each([
    {
      title: "Batman/Superman: World’s Finest",
      startYear: 2022,
      key: "batman/superman: world's finest|2022",
    },
    {
      title: "  Teen   Titans GO! ",
      startYear: 2013,
      key: "teen titans go|2013",
    },
    { title: "Caçador de Marte", startYear: null, key: "cacador de marte|" },
    { title: "Batman — Ano Um", startYear: 1987, key: "batman - ano um|1987" },
  ])("$title ($startYear) → $key", ({ title, startYear, key }) => {
    expect(OriginalContentParser.seriesKey(title, startYear)).toBe(key);
  });
});

describe("OriginalContentParser.looksPortuguese", () => {
  it.each([
    { title: "As Aventuras Do Superman", expected: true },
    { title: "Absolute Caçador De Marte", expected: true },
    { title: "Liga da Justiça", expected: true },
    { title: "Superman e Lois", expected: true },
    { title: "AS AVENTURAS DO SUPERMAN", expected: true },
    { title: "Batman: The World", expected: false },
    { title: "Teen Titans Go!", expected: false },
    { title: "Batman and Robin", expected: false },
    { title: "Dceased", expected: false },
    // um `E` maiúsculo sozinho é letra de sigla ou de nome, não o `e` do português
    { title: "Stars and S.T.R.I.P.E.", expected: false },
    { title: "Mister E", expected: false },
  ])("$title → $expected", ({ title, expected }) => {
    expect(OriginalContentParser.looksPortuguese(title)).toBe(expected);
  });
});
