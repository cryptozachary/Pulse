require('dotenv').config();
require('@nomicfoundation/hardhat-toolbox');


module.exports = {
  solidity: '0.8.18',
  networks: {
    sepolia: {
      url: process.env.ALCHEMY_API_URL,
      accounts: [process.env.DEPLOYER_PRIVATE_KEY]
    }
  }
};
