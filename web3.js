/* SkillSwap web3 layer (ethers v6, no build step needed).
 *
 * In index.html, load ethers BEFORE this file:
 *   <script src="https://cdnjs.cloudflare.com/ajax/libs/ethers/6.7.0/ethers.umd.min.js"></script>
 *   <script src="web3.js"></script>
 */
const CONTRACT_ADDRESS = "PASTE_DEPLOYED_ADDRESS_HERE";
const CHAIN_ID_HEX = "0xaa36a7"; // Sepolia (11155111)

const ABI = [
  "function createListing(string name,string offer,string want,string note) returns (uint256)",
  "function deactivateListing(uint256 id)",
  "function proposeSwap(uint256 listingId,string myOffer) returns (uint256)",
  "function acceptSwap(uint256 swapId)",
  "function confirmCompleted(uint256 swapId)",
  "function cancelSwap(uint256 swapId)",
  "function reputation(address) view returns (uint256)",
  "function getAllListings() view returns (tuple(uint256 id,address owner,string name,string offer,string want,string note,bool active)[])",
  "function getSwapsOf(address user) view returns (tuple(uint256 id,uint256 listingId,address proposer,address partner,string proposerOffer,uint8 status,bool proposerConfirmed,bool partnerConfirmed)[])",
  "event SwapCompleted(uint256 indexed swapId,address indexed a,address indexed b)"
];

const SkillSwapWeb3 = (() => {
  let provider, signer, contract, account;
  const STATUS = ["proposed", "accepted", "completed", "cancelled"];

  async function switchToSepolia() {
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_ID_HEX }] });
    } catch (e) {
      if (e.code === 4902) throw new Error("Add the Sepolia network in MetaMask, then retry.");
      throw e;
    }
  }

  async function connect() {
    if (!window.ethereum) throw new Error("MetaMask not found.");
    await switchToSepolia();
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
    account = await signer.getAddress();
    contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    window.ethereum.on("accountsChanged", () => location.reload());
    window.ethereum.on("chainChanged", () => location.reload());
    return account;
  }

  const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();

  async function send(txPromise) {
    const tx = await txPromise;
    return tx.wait(); // wait until the transaction is mined
  }

  async function getListings() {
    const rows = await contract.getAllListings();
    return rows.filter((l) => l.active).map((l) => ({
      id: Number(l.id), owner: l.owner, ownerShort: short(l.owner),
      name: l.name, offer: l.offer, want: l.want, note: l.note,
      mine: same(l.owner, account),
    }));
  }

  async function getSwaps() {
    const [rows, listings] = await Promise.all([contract.getSwapsOf(account), contract.getAllListings()]);
    return rows.map((s) => {
      const iAmProposer = same(s.proposer, account);
      const listing = listings[Number(s.listingId)];
      return {
        id: Number(s.id),
        status: STATUS[Number(s.status)],
        partner: iAmProposer ? listing.name : short(s.proposer),
        iGet: iAmProposer ? listing.offer : s.proposerOffer,
        iGive: iAmProposer ? s.proposerOffer : listing.offer,
        meConfirmed: iAmProposer ? s.proposerConfirmed : s.partnerConfirmed,
        themConfirmed: iAmProposer ? s.partnerConfirmed : s.proposerConfirmed,
        canAccept: !iAmProposer && Number(s.status) === 0,
      };
    });
  }

  return {
    connect,
    getAccount: () => account,
    getReputation: async () => Number(await contract.reputation(account)),
    getListings,
    getSwaps,
    createListing: (name, offer, want, note) => send(contract.createListing(name, offer, want, note)),
    proposeSwap: (listingId, myOffer) => send(contract.proposeSwap(listingId, myOffer)),
    acceptSwap: (id) => send(contract.acceptSwap(id)),
    confirmCompleted: (id) => send(contract.confirmCompleted(id)),
    cancelSwap: (id) => send(contract.cancelSwap(id)),
  };
})();

/* Example wiring (replace the localStorage load()/save() in the demo UI):
 *
 *   await SkillSwapWeb3.connect();
 *   S.listings = await SkillSwapWeb3.getListings();
 *   S.swaps    = await SkillSwapWeb3.getSwaps();
 *   S.rep      = await SkillSwapWeb3.getReputation();
 *
 *   Post button:    await SkillSwapWeb3.createListing(name, offer, want, note);
 *   Propose button: await SkillSwapWeb3.proposeSwap(listing.id, "My skill");
 *   Accept button:  await SkillSwapWeb3.acceptSwap(swap.id);
 *   Confirm button: await SkillSwapWeb3.confirmCompleted(swap.id);
 *   After each write, re-fetch listings/swaps/reputation and call render().
 *   The "Simulate partner" buttons are no longer needed: the other person
 *   uses their own wallet.
 */
