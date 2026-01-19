// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract HelloWorld {
    string public message;
    event MessageChanged(string newMessage);
    constructor(string memory _msg) {
        message = _msg;
    }
    function setMessage(string memory _msg) public {
        message = _msg;
        emit MessageChanged(_msg);
    }
}
