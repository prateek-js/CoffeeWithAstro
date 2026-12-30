import { renderToStaticMarkup } from "react-dom/server";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { getOperatorPrincipal } from "@/lib/operator-auth";
import AdminLayout from "./layout";

jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/operator-auth", () => ({ getOperatorPrincipal: jest.fn() }));
jest.mock("next/navigation", () => ({
  redirect: jest.fn((destination: string): never => { throw new Error(destination); }),
}));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

const principal = getOperatorPrincipal as unknown as jest.Mock;
const google = auth as unknown as jest.Mock;
const redirectMock = redirect as unknown as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  principal.mockResolvedValue({
    status: "authorized",
    principal: { id: "operator-1", role: "ADMIN", kind: "MANAGED_OPERATOR", credentialsVersion: 1 },
  });
});

it("adds the Operators link without initiating a Google fallback", async () => {
  const html = renderToStaticMarkup(await AdminLayout({ children: <div>Admin content</div> }));
  expect(html).toContain('href="/admin/operators"');
  expect(html).toContain(">Operators<");
  expect(principal).toHaveBeenCalledTimes(1);
  expect(google).not.toHaveBeenCalled();
});

it("retains the guarded login and non-admin redirect behavior", async () => {
  principal.mockResolvedValueOnce({ status: "unauthenticated" });
  await expect(AdminLayout({ children: <div>Protected</div> })).rejects.toThrow("/admin/login");
  principal.mockResolvedValueOnce({ status: "forbidden" });
  await expect(AdminLayout({ children: <div>Protected</div> })).rejects.toThrow("/dashboard");
});
