import { describe, expect, it } from "vitest";
import { emptyData, type Contraction, type Data } from "./logic";
import {
  codeFromHash,
  decodeCode,
  encodeCode,
  LINK_LIMIT,
  mergeContractions,
  shareLink,
} from "./share";

const c = (id: string, start: number, end: number | null, note?: string): Contraction =>
  note ? { id, start, end, note } : { id, start, end };

const data = (): Data => ({
  ...emptyData(),
  contractions: [c("a", 1_000, 61_000), c("b", 120_000, 180_000, "back labour")],
});

describe("partner code", () => {
  it("carries the finished contractions and reads them back", () => {
    expect(decodeCode(encodeCode(data()))).toEqual(data().contractions);
  });

  it("leaves a contraction still running to the phone holding it", () => {
    const d = data();
    d.contractions.push(c("open", 200_000, null));
    expect(decodeCode(encodeCode(d))?.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("only carries what started after a given time", () => {
    expect(decodeCode(encodeCode(data(), 100_000))?.map((x) => x.id)).toEqual(["b"]);
  });

  it("refuses text that is not a code, or is damaged", () => {
    expect(decodeCode("hello")).toBeNull();
    expect(decodeCode("CT1:not base64!!")).toBeNull();
    expect(decodeCode(encodeCode(emptyData()))).toEqual([]);
  });
});

describe("partner link", () => {
  it("puts the code after the hash so it never reaches a server", () => {
    const code = encodeCode(data());
    const link = shareLink(code, "https://example.test/app/");
    expect(link).toBe(`https://example.test/app/#import=${code}`);
    expect(codeFromHash(new URL(link as string).hash)).toBe(code);
  });

  it("gives no link once it is longer than a chat app keeps", () => {
    expect(shareLink(`CT1:${"x".repeat(LINK_LIMIT)}`, "https://example.test/")).toBeNull();
  });

  it("has no code when the address carries none", () => {
    expect(codeFromHash("")).toBeNull();
    expect(codeFromHash("#something")).toBeNull();
  });
});

describe("merging a partner's code", () => {
  it("adds what is new and skips what is already here", () => {
    const { list, added } = mergeContractions(
      [c("a", 1_000, 61_000)],
      [c("a", 1_000, 61_000), c("z", 5_000, 65_000)],
    );
    expect(added).toBe(1);
    expect(list.map((x) => x.id)).toEqual(["a", "z"]);
  });

  it("changes nothing when the code holds only what is here", () => {
    expect(mergeContractions([c("a", 1_000, 61_000)], [c("a", 1_000, 61_000)]).added).toBe(0);
  });
});
