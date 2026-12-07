/**
 * Files exported by SFCC (Salesforce Commerce Cloud), read over WebDAV with an Account Manager
 * API client (client credentials). Shared by independent routines (catalog export, Google
 * Merchant Center feed). Credentials only come from the environment.
 */

const TOKEN_URL = "https://account.demandware.com/dwsso/oauth2/access_token";
const DEFAULT_WEBDAV_BASE =
  "https://production-na01-natura.demandware.net/on/demandware.servlet/webdav/Sites";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} não definido (coloque no .env.local ou nos secrets do workflow).`);
  }
  return value;
}

async function getAccessToken(): Promise<string> {
  const credentials = Buffer.from(
    `${requireEnv("SFCC_CLIENT_ID")}:${requireEnv("SFCC_CLIENT_SECRET")}`,
  ).toString("base64");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) {
    throw new Error(`Falha ao obter token do SFCC: HTTP ${res.status}`);
  }
  const { access_token: token } = (await res.json()) as { access_token?: string };
  if (!token) {
    throw new Error("Resposta de token do SFCC sem access_token.");
  }
  return token;
}

export interface WebdavFile {
  file: string;
  text: string;
  lastModified?: string;
}

/** Any file under the WebDAV Sites root (e.g. /Impex/merchantCenter/NatBrazil/googleMerchantCenter.xml). */
export async function downloadWebdavFile(file: string): Promise<WebdavFile> {
  const base = process.env.SFCC_WEBDAV_BASE || DEFAULT_WEBDAV_BASE;
  const token = await getAccessToken();
  const res = await fetch(base + file, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    throw new Error(`Falha ao baixar ${file}: HTTP ${res.status}`);
  }
  const lastModified = res.headers.get("last-modified");
  return {
    file,
    text: await res.text(),
    lastModified: lastModified ? new Date(lastModified).toISOString() : undefined,
  };
}
