// scripts/deploy.js
const { ethers } = require('hardhat');

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log('Account:', deployer.address);

  // getBalance via the provider
  const balanceBN = await ethers.provider.getBalance(deployer.address);
  // v6: use ethers.formatEther, not ethers.utils.formatEther
  console.log('Balance (ETH):', ethers.formatEther(balanceBN));

  // deploy your contract
  const Hello = await ethers.getContractFactory('HelloWorld');
  const hello = await Hello.deploy('Hello, Ethereum!');
  await hello.waitForDeployment();            // v6-style

  // v6: the deployed address is .target, not .address
  console.log('Contract deployed to:', hello.target);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
