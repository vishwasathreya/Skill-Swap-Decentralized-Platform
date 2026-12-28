// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title SkillSwap
/// @notice Listings of skills offered/wanted, two-sided swap confirmation,
///         and on-chain reputation (1 credit per completed swap).
contract SkillSwap {
    enum Status { Proposed, Accepted, Completed, Cancelled }

    struct Listing {
        uint256 id;
        address owner;
        string name;
        string offer;
        string want;
        string note;      // short text, or an IPFS CID for longer profile data
        bool active;
    }

    struct Swap {
        uint256 id;
        uint256 listingId;
        address proposer;       // the person who clicked "Propose swap"
        address partner;        // the listing owner
        string proposerOffer;   // what the proposer will teach in return
        Status status;
        bool proposerConfirmed;
        bool partnerConfirmed;
    }

    Listing[] private listings;
    Swap[] private swaps;

    mapping(address => uint256) public reputation;
    mapping(uint256 => mapping(address => bool)) public hasOpenProposal;

    event ListingCreated(uint256 indexed id, address indexed owner, string offer, string want);
    event ListingDeactivated(uint256 indexed id);
    event SwapProposed(uint256 indexed swapId, uint256 indexed listingId, address indexed proposer, address partner);
    event SwapAccepted(uint256 indexed swapId);
    event SwapConfirmed(uint256 indexed swapId, address indexed by);
    event SwapCompleted(uint256 indexed swapId, address indexed a, address indexed b);
    event SwapCancelled(uint256 indexed swapId, address indexed by);

    // ---------- Listings ----------

    function createListing(
        string calldata name,
        string calldata offer,
        string calldata want,
        string calldata note
    ) external returns (uint256 id) {
        _checkLen(name, 1, 40);
        _checkLen(offer, 1, 100);
        _checkLen(want, 1, 100);
        _checkLen(note, 0, 300);

        id = listings.length;
        listings.push(Listing(id, msg.sender, name, offer, want, note, true));
        emit ListingCreated(id, msg.sender, offer, want);
    }

    function deactivateListing(uint256 id) external {
        require(id < listings.length, "No such listing");
        Listing storage l = listings[id];
        require(l.owner == msg.sender, "Not your listing");
        require(l.active, "Already inactive");
        l.active = false;
        emit ListingDeactivated(id);
    }

    // ---------- Swaps ----------

    function proposeSwap(uint256 listingId, string calldata myOffer) external returns (uint256 swapId) {
        require(listingId < listings.length, "No such listing");
        Listing storage l = listings[listingId];
        require(l.active, "Listing not active");
        require(l.owner != msg.sender, "Cannot swap with yourself");
        require(!hasOpenProposal[listingId][msg.sender], "Already proposed");
        _checkLen(myOffer, 1, 100);

        hasOpenProposal[listingId][msg.sender] = true;
        swapId = swaps.length;
        swaps.push(Swap(swapId, listingId, msg.sender, l.owner, myOffer, Status.Proposed, false, false));
        emit SwapProposed(swapId, listingId, msg.sender, l.owner);
    }

    function acceptSwap(uint256 swapId) external {
        Swap storage s = _swap(swapId);
        require(msg.sender == s.partner, "Only the listing owner can accept");
        require(s.status == Status.Proposed, "Not in proposed state");
        s.status = Status.Accepted;
        emit SwapAccepted(swapId);
    }

    /// @notice Each side calls this after the sessions happened.
    ///         When both have confirmed, each earns +1 reputation.
    function confirmCompleted(uint256 swapId) external {
        Swap storage s = _swap(swapId);
        require(s.status == Status.Accepted, "Swap not accepted");

        if (msg.sender == s.proposer) {
            require(!s.proposerConfirmed, "Already confirmed");
            s.proposerConfirmed = true;
        } else if (msg.sender == s.partner) {
            require(!s.partnerConfirmed, "Already confirmed");
            s.partnerConfirmed = true;
        } else {
            revert("Not a participant");
        }
        emit SwapConfirmed(swapId, msg.sender);

        if (s.proposerConfirmed && s.partnerConfirmed) {
            s.status = Status.Completed;
            hasOpenProposal[s.listingId][s.proposer] = false;
            reputation[s.proposer] += 1;
            reputation[s.partner] += 1;
            emit SwapCompleted(swapId, s.proposer, s.partner);
        }
    }

    function cancelSwap(uint256 swapId) external {
        Swap storage s = _swap(swapId);
        require(msg.sender == s.proposer || msg.sender == s.partner, "Not a participant");
        require(s.status == Status.Proposed || s.status == Status.Accepted, "Cannot cancel");
        s.status = Status.Cancelled;
        hasOpenProposal[s.listingId][s.proposer] = false;
        emit SwapCancelled(swapId, msg.sender);
    }

    // ---------- Reads ----------

    function listingCount() external view returns (uint256) { return listings.length; }
    function swapCount() external view returns (uint256) { return swaps.length; }

    function getListing(uint256 id) external view returns (Listing memory) {
        require(id < listings.length, "No such listing");
        return listings[id];
    }

    function getSwap(uint256 id) external view returns (Swap memory) {
        require(id < swaps.length, "No such swap");
        return swaps[id];
    }

    /// @dev Fine for a demo. For large boards, index events with a subgraph and page results.
    function getAllListings() external view returns (Listing[] memory) {
        return listings;
    }

    function getSwapsOf(address user) external view returns (Swap[] memory out) {
        uint256 n;
        for (uint256 i = 0; i < swaps.length; i++) {
            if (swaps[i].proposer == user || swaps[i].partner == user) n++;
        }
        out = new Swap[](n);
        uint256 j;
        for (uint256 i = 0; i < swaps.length; i++) {
            if (swaps[i].proposer == user || swaps[i].partner == user) out[j++] = swaps[i];
        }
    }

    // ---------- Internal ----------

    function _swap(uint256 id) private view returns (Swap storage) {
        require(id < swaps.length, "No such swap");
        return swaps[id];
    }

    function _checkLen(string calldata s, uint256 min, uint256 max) private pure {
        uint256 len = bytes(s).length;
        require(len >= min && len <= max, "Bad text length");
    }
}
