import { createC2pa, Reader, Context } from "@contentauth/c2pa-web";
import wasmSrc from "@contentauth/c2pa-web/resources/c2pa.wasm?url";
// Use a blob worker so it inherits the document's CSP. No CDN or trust-list fetches.
export async function inspectC2pa(blob: Blob): Promise<string> {
  const sdk = await createC2pa({ wasmSrc });
  try {
    const context = new Context({
      verify: {
        verifyAfterReading: true,
        verifyTrust: false,
        verifyTimestampTrust: false,
        ocspFetch: false,
        remoteManifestFetch: false,
      },
    });
    const reader = await Reader.fromBlob(sdk, blob.type, blob, context);
    if (!reader)
      return "Unverified — container found, SDK did not read a manifest";
    try {
      const store = await reader.manifestStore();
      if (store.validation_state === "Invalid")
        return "Invalid — local signature or content validation failed";
      if (
        store.validation_state === "Valid" ||
        store.validation_state === "Trusted"
      )
        return "Verified integrity — signer trust and revocation unverified (offline)";
      return (
        "Unverified — " +
        (store.validation_status?.map((s) => s.code).join(", ") ||
          "SDK returned no validation state")
      );
    } finally {
      await reader.free();
    }
  } finally {
    sdk.dispose();
  }
}
