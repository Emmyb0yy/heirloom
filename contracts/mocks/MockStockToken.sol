// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice TEST ONLY. Mimics the rules of Robinhood's real Stock token contract:
///         a global pause, a blocklist checked on sender/recipient/caller, and an issuer burn.
contract MockStockToken is ERC20 {
    error IsPaused();
    error Blocked(address account);

    bool public paused;
    mapping(address => bool) public isBlocked;

    constructor(string memory name_, string memory symbol_) ERC20(name_, symbol_) {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setPaused(bool p) external {
        paused = p;
    }

    function setBlocked(address account, bool b) external {
        isBlocked[account] = b;
    }

    /// Same power as Robinhood's ADMIN_BURNER_ROLE: burn from anyone.
    function adminBurn(address from, uint256 amount) external {
        _burn(from, amount);
    }

    function transfer(address to, uint256 value) public override returns (bool) {
        _check(to);
        _check(_msgSender());
        return super.transfer(to, value);
    }

    function transferFrom(address from, address to, uint256 value) public override returns (bool) {
        _check(from);
        _check(to);
        _check(_msgSender());
        return super.transferFrom(from, to, value);
    }

    function _check(address account) private view {
        if (paused) revert IsPaused();
        if (isBlocked[account]) revert Blocked(account);
    }
}
