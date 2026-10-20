export interface ProviderCredential {
  readonly provider: string;
  readonly apiKey: string;
  readonly baseUrl: string | undefined;
}

/** Write-only store of bring-your-own-key credentials. The key is never read back through the api. */
export interface CredentialVault {
  put(ownerId: string, credential: ProviderCredential): Promise<void>;
}
