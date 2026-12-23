import { describe, expect, it } from "vitest";
import sharp from "sharp";

describe("Sharp native renderer", () => {
  it("composes a pixel overlay into a PNG in memory", async () => {
    const base = {
      create: {
        width: 2,
        height: 2,
        channels: 3 as const,
        background: "#ff0000",
      },
    };
    const overlay = await sharp({
      create: { width: 1, height: 1, channels: 3, background: "#0000ff" },
    })
      .png()
      .toBuffer();
    const image = await sharp(base)
      .composite([{ input: overlay, left: 0, top: 0 }])
      .png()
      .toBuffer();
    const metadata = await sharp(image).metadata();
    expect(metadata).toMatchObject({ format: "png", width: 2, height: 2 });
    const pixels = await sharp(image).removeAlpha().raw().toBuffer();
    expect([...pixels.subarray(0, 3)]).toEqual([0, 0, 255]);
    expect([...pixels.subarray(3, 6)]).toEqual([255, 0, 0]);
  });

  it("rejects invalid image input", async () => {
    await expect(
      sharp(Buffer.from("invalid")).png().toBuffer(),
    ).rejects.toThrow();
  });
});
