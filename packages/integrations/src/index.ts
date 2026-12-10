export interface Connector {
  readonly mode: "simulated";
  check(): Promise<{ status: "unknown"; simulated: true }>;
}
export const simulatedConnector: Connector = {
  mode: "simulated",
  async check() {
    return { status: "unknown", simulated: true };
  },
};
