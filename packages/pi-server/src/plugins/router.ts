import type { RemoteContract, RemoteContractClient } from "@manuelselch/pi-sdk/plugins";

export interface Provider {
  contract: RemoteContract;
  handlers: ReadonlyMap<string, (input: unknown) => unknown>;
}

export function createProvider(contract: RemoteContract, implementation: object): Provider {
  const handlers = new Map<string, (input: unknown) => unknown>();
  for (const name of Object.keys(contract.methods)) {
    const handler = (implementation as Record<string, unknown>)[name];
    if (!Object.hasOwn(implementation, name) || typeof handler !== "function")
      throw new Error(`Missing implementation for ${contract.id}.${name}`);
    handlers.set(name, input => handler.call(implementation, input));
  }
  return { contract, handlers };
}

export function createContractClient<C extends RemoteContract>(contract: C, lookup: () => Provider | undefined): RemoteContractClient<C> {
  const methods = Object.keys(contract.methods).map(name => [name, async (input: unknown) => {
    const provider = lookup();
    const assertAvailable = () => {
      if (!provider || lookup() !== provider) throw new Error(`Contract unavailable: ${contract.id}`);
    };
    assertAvailable();
    if (provider!.contract.version !== contract.version) throw new Error(`Contract version mismatch: ${contract.id}`);
    const method = Object.hasOwn(provider!.contract.methods, name) ? provider!.contract.methods[name] : undefined;
    const handler = provider!.handlers.get(name);
    if (!method || !handler) throw new Error(`Contract method unavailable: ${contract.id}.${name}`);
    const argument = method.input.parse(input);
    assertAvailable();
    const result = await handler(argument);
    assertAvailable();
    const output = method.output.parse(result);
    assertAvailable();
    return output;
  }]);
  return Object.freeze(Object.fromEntries(methods)) as RemoteContractClient<C>;
}
