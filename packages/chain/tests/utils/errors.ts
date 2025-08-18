import { expect } from "chai";

export function expectErrorIncludes(
  func: (() => any) | (() => Promise<any>) | Promise<any>,
  message: string
): Promise<void>;

export async function expectErrorIncludes(
  func: void | Promise<any> | (() => any) | (() => Promise<any>),
  message: string
) {
  try {
    const result = typeof func === "function" ? func() : func;
    await Promise.resolve(result);
    throw new Error("The error was not thrown");
  } catch (error: any) {
    expect(error.message).to.include(message);
  }
}
