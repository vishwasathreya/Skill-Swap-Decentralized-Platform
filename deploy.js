const hre = require("hardhat");

async function main() {
  const SkillSwap = await hre.ethers.getContractFactory("SkillSwap");
  const c = await SkillSwap.deploy();
  await c.waitForDeployment();
  console.log("SkillSwap deployed to:", await c.getAddress());
  console.log("Paste this address into frontend/web3.js (CONTRACT_ADDRESS).");
}

main().catch((e) => { console.error(e); process.exit(1); });
