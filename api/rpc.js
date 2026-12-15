// Read-only relay for BNB Chain RPC, used only when a browser can't reach a public endpoint itself.
// Allows calls and log reads. Nothing that signs or sends.
const UP = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed1.defibit.io'];
const OK = new Set(['eth_call', 'eth_getLogs', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_getBalance', 'eth_chainId']);
module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  let b = req.body;
  try { if (typeof b === 'string') b = JSON.parse(b); } catch (e) { b = null; }
  const list = Array.isArray(b) ? b : [b];
  if (!list.length || list.length > 60 || list.some(x => !x || !OK.has(x.method) || !Array.isArray(x.params))) {
    res.status(400).json({ error: 'method not allowed' }); return;
  }
  const body = JSON.stringify(list.map((x, i) => ({ jsonrpc: '2.0', id: x.id ?? i, method: x.method, params: x.params })));
  for (const u of UP) {
    try {
      const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      if (!r.ok) { console.log('upstream', u, r.status); continue; }
      const j = await r.json();
      res.setHeader('cache-control', 'public, s-maxage=8, stale-while-revalidate=30');
      res.status(200).json(Array.isArray(b) ? j : (Array.isArray(j) ? j[0] : j));
      return;
    } catch (e) { console.log('upstream', u, String(e)); }
  }
  res.status(502).json({ error: 'upstream' });
};
