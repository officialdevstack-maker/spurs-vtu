export type BilalsadasubCableOperator = { cableName: string };
export type LocalCableOperator = { id: string; name: string };

function normalizeCableName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function cableProviderId(cableName: string): string {
  const normalized = normalizeCableName(cableName);
  if (normalized === "dstv") return "1";
  if (normalized === "gotv") return "2";
  if (normalized === "startimes" || normalized === "startime") return "3";
  return cableName.trim();
}

export function mergeBilalsadasubCableOperatorCodes(
  plans: BilalsadasubCableOperator[],
  localOperators: LocalCableOperator[],
  currentCodes: Record<string, string>,
): { codes: Record<string, string>; matched: number } {
  const remoteNamesByOperator = new Map<string, string>();
  for (const plan of plans) {
    const normalized = normalizeCableName(plan.cableName);
    if (normalized) remoteNamesByOperator.set(normalized, plan.cableName);
  }

  const codes = { ...currentCodes };
  let matched = 0;
  for (const operator of localOperators) {
    const remoteName = remoteNamesByOperator.get(normalizeCableName(operator.name));
    if (!remoteName) continue;
    codes[operator.id] = cableProviderId(remoteName);
    matched++;
  }
  return { codes, matched };
}
