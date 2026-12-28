const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("SkillSwap", () => {
  let c, asha, ravi, eve;

  beforeEach(async () => {
    [, asha, ravi, eve] = await ethers.getSigners();
    const F = await ethers.getContractFactory("SkillSwap");
    c = await F.deploy();
    await c.connect(asha).createListing("Asha", "Python", "Guitar", "Evenings");
  });

  it("completes a swap and awards reputation to both sides", async () => {
    await c.connect(ravi).proposeSwap(0, "Guitar");
    await c.connect(asha).acceptSwap(0);
    await c.connect(ravi).confirmCompleted(0);
    expect(await c.reputation(ravi.address)).to.equal(0); // one side is not enough
    await c.connect(asha).confirmCompleted(0);
    expect(await c.reputation(ravi.address)).to.equal(1);
    expect(await c.reputation(asha.address)).to.equal(1);
    expect((await c.getSwap(0)).status).to.equal(2); // Completed
  });

  it("blocks swapping with yourself", async () => {
    await expect(c.connect(asha).proposeSwap(0, "x")).to.be.revertedWith("Cannot swap with yourself");
  });

  it("blocks duplicate proposals", async () => {
    await c.connect(ravi).proposeSwap(0, "Guitar");
    await expect(c.connect(ravi).proposeSwap(0, "Guitar")).to.be.revertedWith("Already proposed");
  });

  it("only the listing owner can accept", async () => {
    await c.connect(ravi).proposeSwap(0, "Guitar");
    await expect(c.connect(eve).acceptSwap(0)).to.be.revertedWith("Only the listing owner can accept");
  });

  it("cannot confirm before acceptance or as an outsider", async () => {
    await c.connect(ravi).proposeSwap(0, "Guitar");
    await expect(c.connect(ravi).confirmCompleted(0)).to.be.revertedWith("Swap not accepted");
    await c.connect(asha).acceptSwap(0);
    await expect(c.connect(eve).confirmCompleted(0)).to.be.revertedWith("Not a participant");
  });

  it("cannot double-confirm for reputation", async () => {
    await c.connect(ravi).proposeSwap(0, "Guitar");
    await c.connect(asha).acceptSwap(0);
    await c.connect(ravi).confirmCompleted(0);
    await expect(c.connect(ravi).confirmCompleted(0)).to.be.revertedWith("Already confirmed");
  });
});
