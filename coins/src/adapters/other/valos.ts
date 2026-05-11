import { formatUnits } from "ethers";
import { Write } from "../utils/dbInterfaces";
import { getApi } from "../utils/sdk";
import { addToDBWritesList, getTokenAndRedirectData } from "../utils/database";

const chain = "monad";
const adapter = "valos";

const VUSD = {
  symbol: "vUSD",
  address: "0x8d3F9f9Eb2f5E8B48EFBB4074440D1E2A34Bc365",
  decimals: 6,
};

const AUSD = {
  symbol: "AUSD",
  address: "0x00000000eFE302BEAA2b3e6e1b18d08D69a9012a",
  decimals: 6,
};

const MORPHO_ORACLE = "0xf07e835C4Ec57ED880159aEF393E8fF9F66e75c0";

const abi = {
  price: "function price() view returns (uint256)",
};

export async function valos(timestamp: number = 0) {
  const api = await getApi(chain, timestamp);

  const oraclePriceRaw = await api.call({
    target: MORPHO_ORACLE,
    abi: abi.price,
  });

  // Morpho oracle prices are scaled by 1e36.
  // In this market, the oracle reports vUSD / AUSD.
  const vUsdPerAusd = parseFloat(formatUnits(oraclePriceRaw, 36));

  if (!Number.isFinite(vUsdPerAusd) || vUsdPerAusd < 0.5 || vUsdPerAusd > 2) {
    throw new Error(`Invalid oracle price for vUSD/AUSD: ${vUsdPerAusd}`);
  }

  // Fetch AUSD/USD from DefiLlama's existing coin price database.
  const [ausdData] = await getTokenAndRedirectData(
    [AUSD.address],
    chain,
    timestamp,
  );

  if (!ausdData?.price) {
    throw new Error("AUSD price not found in DefiLlama coins DB");
  }

  const vUsdUsdPrice = vUsdPerAusd * ausdData.price;

  const writes: Write[] = [];

  addToDBWritesList(
    writes,
    chain,
    VUSD.address,
    vUsdUsdPrice,
    VUSD.decimals,
    VUSD.symbol,
    timestamp,
    adapter,
    0.9,
  );

  return writes;
}