"use client";

import * as Clerk from "@clerk/elements/common";
import * as SignIn from "@clerk/elements/sign-in";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthFormShell } from "@/components/auth/AuthFormShell";
import { cn } from "@/lib/utils";
import { Loader2Icon } from "lucide-react";

/**
 * Sign-in page — re-skinned to match the landing aesthetic (calm, monochrome,
 * dark-first). The Clerk Elements state machine (<SignIn.Root> + Steps +
 * Strategies + Loading + Action + SafeIdentifier + Field/Input/Label/
 * FieldError + OTP render) is unchanged. Only the visual chrome was swapped:
 *  - per-step shadcn <Card> replaced with a single AuthFormShell
 *  - OTP cell render preserved (still uses status data attribute styling)
 *  - resend fallback preserved (still receives `resendableAfter` prop)
 */
export default function SignInPage() {
  return (
    <SignIn.Root>
      <Clerk.Loading>
        {(isGlobalLoading) => (
          <>
            {/* ── Step 1 — identifier ─────────────────────────────────────── */}
            <SignIn.Step name="start">
              <AuthFormShell
                eyebrow="Sign in"
                title="Welcome back."
                description="Use the email tied to your account. We'll send a code or take you to your password — whichever's set up."
                footer={
                  <Button variant="link" size="sm" asChild>
                    <Clerk.Link navigate="sign-up">
                      Don&apos;t have an account?{" "}
                      <span className="text-foreground">Sign up</span>
                    </Clerk.Link>
                  </Button>
                }
              >
                <Clerk.Field name="identifier" className="space-y-2">
                  <Clerk.Label asChild>
                    <Label>Email address</Label>
                  </Clerk.Label>
                  <Clerk.Input type="email" required asChild>
                    <Input placeholder="you@example.com" />
                  </Clerk.Input>
                  <Clerk.FieldError className="block text-sm text-destructive" />
                </Clerk.Field>

                <SignIn.Action submit asChild>
                  <Button disabled={isGlobalLoading} className="w-full">
                    <Clerk.Loading>
                      {(isLoading) =>
                        isLoading ? (
                          <Loader2Icon className="size-4 animate-spin" />
                        ) : (
                          "Continue"
                        )
                      }
                    </Clerk.Loading>
                  </Button>
                </SignIn.Action>
              </AuthFormShell>
            </SignIn.Step>

            {/* ── Step 2 — choose strategy fallback ──────────────────────── */}
            <SignIn.Step name="choose-strategy">
              <AuthFormShell
                eyebrow="Another method"
                title="Try a different way in."
                description="Pick whichever you'd rather use right now."
              >
                <div className="grid gap-2">
                  <SignIn.SupportedStrategy name="email_code" asChild>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isGlobalLoading}
                      className="w-full justify-start"
                    >
                      Email me a code
                    </Button>
                  </SignIn.SupportedStrategy>
                  <SignIn.SupportedStrategy name="password" asChild>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isGlobalLoading}
                      className="w-full justify-start"
                    >
                      Use my password
                    </Button>
                  </SignIn.SupportedStrategy>
                </div>

                <SignIn.Action navigate="previous" asChild>
                  <Button
                    variant="ghost"
                    disabled={isGlobalLoading}
                    className="w-full"
                  >
                    <Clerk.Loading>
                      {(isLoading) =>
                        isLoading ? (
                          <Loader2Icon className="size-4 animate-spin" />
                        ) : (
                          "Go back"
                        )
                      }
                    </Clerk.Loading>
                  </Button>
                </SignIn.Action>
              </AuthFormShell>
            </SignIn.Step>

            {/* ── Step 3 — verifications (password + email_code) ─────────── */}
            <SignIn.Step name="verifications">
              <SignIn.Strategy name="password">
                <AuthFormShell
                  eyebrow="Password"
                  title="Enter your password."
                  description={
                    <>
                      Welcome back{" "}
                      <span className="text-foreground">
                        <SignIn.SafeIdentifier />
                      </span>
                      .
                    </>
                  }
                  footer={
                    <SignIn.Action navigate="choose-strategy" asChild>
                      <Button type="button" size="sm" variant="link">
                        Use another method
                      </Button>
                    </SignIn.Action>
                  }
                >
                  <Clerk.Field name="password" className="space-y-2">
                    <Clerk.Label asChild>
                      <Label>Password</Label>
                    </Clerk.Label>
                    <Clerk.Input type="password" asChild>
                      <Input placeholder="••••••••" />
                    </Clerk.Input>
                    <Clerk.FieldError className="block text-sm text-destructive" />
                  </Clerk.Field>

                  <SignIn.Action submit asChild>
                    <Button disabled={isGlobalLoading} className="w-full">
                      <Clerk.Loading>
                        {(isLoading) =>
                          isLoading ? (
                            <Loader2Icon className="size-4 animate-spin" />
                          ) : (
                            "Continue"
                          )
                        }
                      </Clerk.Loading>
                    </Button>
                  </SignIn.Action>
                </AuthFormShell>
              </SignIn.Strategy>

              <SignIn.Strategy name="email_code">
                <AuthFormShell
                  eyebrow="Verification"
                  title="Check your email."
                  description={
                    <>
                      We sent a code to{" "}
                      <span className="text-foreground">
                        <SignIn.SafeIdentifier />
                      </span>
                      . Drop it below.
                    </>
                  }
                  footer={
                    <SignIn.Action navigate="choose-strategy" asChild>
                      <Button size="sm" variant="link">
                        Use another method
                      </Button>
                    </SignIn.Action>
                  }
                >
                  <Clerk.Field name="code" className="space-y-3">
                    <Clerk.Label className="sr-only">
                      Email verification code
                    </Clerk.Label>
                    <div className="flex justify-center">
                      <Clerk.Input
                        type="otp"
                        autoSubmit
                        className="flex justify-center has-[:disabled]:opacity-50"
                        render={({ value, status }) => (
                          <div
                            data-status={status}
                            className={cn(
                              "relative flex h-10 w-10 items-center justify-center border-y border-r border-input text-sm transition-all first:rounded-l-md first:border-l last:rounded-r-md",
                              "data-[status=selected]:z-10 data-[status=selected]:ring-2 data-[status=selected]:ring-ring",
                              "data-[status=cursor]:z-10 data-[status=cursor]:ring-2 data-[status=cursor]:ring-ring",
                            )}
                          >
                            {value}
                          </div>
                        )}
                      />
                    </div>
                    <Clerk.FieldError className="block text-center text-sm text-destructive" />
                    <div className="text-center">
                      <SignIn.Action
                        asChild
                        resend
                        fallback={({
                          resendableAfter,
                        }: {
                          resendableAfter: number;
                        }) => (
                          <Button
                            variant="link"
                            size="sm"
                            disabled
                            className="text-muted-foreground"
                          >
                            Didn&apos;t receive a code? Resend (
                            <span className="tabular-nums">
                              {resendableAfter}
                            </span>
                            )
                          </Button>
                        )}
                      >
                        <Button variant="link" size="sm">
                          Didn&apos;t receive a code? Resend
                        </Button>
                      </SignIn.Action>
                    </div>
                  </Clerk.Field>

                  <SignIn.Action submit asChild>
                    <Button disabled={isGlobalLoading} className="w-full">
                      <Clerk.Loading>
                        {(isLoading) =>
                          isLoading ? (
                            <Loader2Icon className="size-4 animate-spin" />
                          ) : (
                            "Continue"
                          )
                        }
                      </Clerk.Loading>
                    </Button>
                  </SignIn.Action>
                </AuthFormShell>
              </SignIn.Strategy>
            </SignIn.Step>
          </>
        )}
      </Clerk.Loading>
    </SignIn.Root>
  );
}
