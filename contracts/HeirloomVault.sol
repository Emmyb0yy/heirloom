// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title  HeirloomVault
/// @notice Holds Robinhood Stock Tokens as gifts until someone with the gift link claims them.
///
/// How a gift link works:
///   1. The sender's browser makes a brand-new, single-use key pair for the gift.
///      The PRIVATE half goes into the link after the "#". Only its PUBLIC address
///      (`claimKey`) is stored here, so the chain never sees the secret.
///   2. To claim, the link holder signs "send gift #id to <recipient>" with the secret.
///      Because the signature names the recipient, nobody who sees the claim
///      transaction can copy it and redirect the gift to themselves.
///   3. Anyone may submit the claim (so a helper service can pay gas for a new user),
///      but the tokens always go to the recipient named in the signature.
///
/// What the owner can and cannot do:
///   - CAN choose which tokens may be wrapped (only official Robinhood Stock Tokens).
///   - CANNOT move, freeze or take anyone's gift. There is no pause and no withdraw.
///
/// Outside risks (from the Robinhood Stock Token contract itself, not this vault):
///   - Robinhood can pause all Stock Token transfers. Claims and refunds revert while
///     paused and simply work again once unpaused; nothing is lost.
///   - Robinhood can block an address. A blocked recipient cannot receive; a blocked
///     sender cannot be refunded.
///   - Robinhood's issuer can burn tokens from any address (adminBurn), including this vault.
contract HeirloomVault is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status {
        None,
        Open,
        Claimed,
        Refunded
    }

    struct Gift {
        address sender;
        address token;
        address claimKey; // public address of the secret key inside the gift link
        uint64 unlockAt; // claimable from this time (seconds); 0 or past = right away
        uint64 expiresAt; // no claims from this time on; 0 = never expires
        Status status;
        uint256 amount; // raw token units (18 decimals), unaffected by stock splits
    }

    /// @dev Domain tag so a claim signature can't be reused for any other purpose.
    bytes32 public constant CLAIM_TAG = keccak256("HEIRLOOM_CLAIM_V1");

    uint256 public nextGiftId = 1;
    mapping(uint256 => Gift) public gifts;
    mapping(address => bool) public allowedToken;
    /// @notice Each link key opens exactly one gift, ever.
    mapping(address => bool) public claimKeyUsed;

    event TokenAllowed(address indexed token, bool allowed);
    event GiftCreated(
        uint256 indexed id,
        address indexed sender,
        address indexed token,
        uint256 amount,
        address claimKey,
        uint64 unlockAt,
        uint64 expiresAt
    );
    event GiftClaimed(uint256 indexed id, address indexed recipient, address indexed relayer);
    event GiftRefunded(uint256 indexed id, address indexed sender);

    error TokenNotAllowed();
    error ZeroAmount();
    error ZeroAddress();
    error ClaimKeyAlreadyUsed();
    error BadExpiry();
    error NotOpen();
    error NotYetUnlocked(uint64 unlockAt);
    error Expired();
    error BadSignature();
    error NotSender();

    constructor(address initialOwner, address[] memory initialTokens) Ownable(initialOwner) {
        for (uint256 i = 0; i < initialTokens.length; i++) {
            _setTokenAllowed(initialTokens[i], true);
        }
    }

    // ------------------------------------------------------------------
    // Owner: token list only
    // ------------------------------------------------------------------

    /// @notice Turning a token off only stops NEW gifts. Existing gifts can still be claimed or refunded.
    function setTokenAllowed(address token, bool allowed) external onlyOwner {
        _setTokenAllowed(token, allowed);
    }

    function _setTokenAllowed(address token, bool allowed) private {
        if (token == address(0)) revert ZeroAddress();
        allowedToken[token] = allowed;
        emit TokenAllowed(token, allowed);
    }

    // ------------------------------------------------------------------
    // Wrap
    // ------------------------------------------------------------------

    /// @notice Lock `amount` of `token` as a gift. Approve this vault for the token first.
    /// @param claimKey  public address of the link's secret key (made fresh in the browser)
    /// @param unlockAt  earliest claim time (0 = right away)
    /// @param expiresAt claims stop at this time (0 = never); the sender can refund any time before a claim
    function createGift(address token, uint256 amount, address claimKey, uint64 unlockAt, uint64 expiresAt)
        external
        nonReentrant
        returns (uint256 id)
    {
        if (!allowedToken[token]) revert TokenNotAllowed();
        if (amount == 0) revert ZeroAmount();
        if (claimKey == address(0)) revert ZeroAddress();
        if (claimKeyUsed[claimKey]) revert ClaimKeyAlreadyUsed();
        if (expiresAt != 0 && (expiresAt <= block.timestamp || expiresAt <= unlockAt)) revert BadExpiry();

        claimKeyUsed[claimKey] = true;

        // Count what actually arrived, in case a token ever takes a fee on transfer.
        uint256 before = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = IERC20(token).balanceOf(address(this)) - before;
        if (received == 0) revert ZeroAmount();

        id = nextGiftId++;
        gifts[id] = Gift({
            sender: msg.sender,
            token: token,
            claimKey: claimKey,
            unlockAt: unlockAt,
            expiresAt: expiresAt,
            status: Status.Open,
            amount: received
        });

        emit GiftCreated(id, msg.sender, token, received, claimKey, unlockAt, expiresAt);
    }

    // ------------------------------------------------------------------
    // Claim
    // ------------------------------------------------------------------

    /// @notice The message the link's secret key must sign to release gift `id` to `recipient`.
    function claimDigest(uint256 id, address recipient) public view returns (bytes32) {
        return MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(CLAIM_TAG, block.chainid, address(this), id, recipient))
        );
    }

    /// @notice Release gift `id` to `recipient`. Anyone can submit this; only the link holder can sign it.
    function claim(uint256 id, address recipient, bytes calldata signature) external nonReentrant {
        Gift storage g = gifts[id];
        if (g.status != Status.Open) revert NotOpen();
        if (recipient == address(0)) revert ZeroAddress();
        if (block.timestamp < g.unlockAt) revert NotYetUnlocked(g.unlockAt);
        if (g.expiresAt != 0 && block.timestamp >= g.expiresAt) revert Expired();
        if (ECDSA.recover(claimDigest(id, recipient), signature) != g.claimKey) revert BadSignature();

        g.status = Status.Claimed;
        IERC20(g.token).safeTransfer(recipient, g.amount);

        emit GiftClaimed(id, recipient, msg.sender);
    }

    // ------------------------------------------------------------------
    // Return to sender
    // ------------------------------------------------------------------

    /// @notice The sender takes back a gift nobody has claimed yet (any time, including while sealed or expired).
    function refund(uint256 id) external nonReentrant {
        Gift storage g = gifts[id];
        if (g.status != Status.Open) revert NotOpen();
        if (msg.sender != g.sender) revert NotSender();

        g.status = Status.Refunded;
        IERC20(g.token).safeTransfer(g.sender, g.amount);

        emit GiftRefunded(id, g.sender);
    }

    // ------------------------------------------------------------------
    // Helpers for the website
    // ------------------------------------------------------------------

    function getGift(uint256 id) external view returns (Gift memory) {
        return gifts[id];
    }
}
