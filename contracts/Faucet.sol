// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract Faucet is Ownable {
    IERC20 public immutable learnToken;
    uint256 public ethAmount;
    uint256 public learnAmount;

    event Claimed(address indexed recipient, uint256 ethAmount, uint256 learnAmount);
    event AmountsUpdated(uint256 ethAmount, uint256 learnAmount);

    constructor(
        address initialOwner,
        IERC20 token,
        uint256 initialEthAmount,
        uint256 initialLearnAmount
    ) Ownable(initialOwner) {
        learnToken = token;
        ethAmount = initialEthAmount;
        learnAmount = initialLearnAmount;
    }

    receive() external payable {}

    function setAmounts(uint256 nextEthAmount, uint256 nextLearnAmount) external onlyOwner {
        ethAmount = nextEthAmount;
        learnAmount = nextLearnAmount;
        emit AmountsUpdated(nextEthAmount, nextLearnAmount);
    }

    function claim(address payable recipient) external onlyOwner {
        require(address(this).balance >= ethAmount, "FAUCET_ETH_LOW");
        require(learnToken.balanceOf(address(this)) >= learnAmount, "FAUCET_LEARN_LOW");

        if (ethAmount > 0) {
            (bool sent, ) = recipient.call{value: ethAmount}("");
            require(sent, "ETH_SEND_FAILED");
        }

        require(learnToken.transfer(recipient, learnAmount), "LEARN_SEND_FAILED");

        emit Claimed(recipient, ethAmount, learnAmount);
    }
}
