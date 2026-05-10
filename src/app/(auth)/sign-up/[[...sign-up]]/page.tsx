"use client";

import * as Clerk from "@clerk/elements/common";
import * as SignUp from "@clerk/elements/sign-up";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthFormShell } from "@/components/auth/AuthFormShell";
import { cn } from "@/lib/utils";
import { Loader2Icon } from "lucide-react";

/**
 * Sign-up page — re-skinned to match the landing aesthetic. The Clerk
 * Elements state machine (<SignUp.Root> + Steps + Strategies + Loading +
 * Action + Captcha + Field/Input/Label/FieldError + OTP render with caret) is
 * unchanged. Only the visual chrome was swapped to AuthFormShell.
 */
export default function SignUpPage() {
  return (
    <SignUp.Root>
      <Clerk.Loading>
        {(isGlobalLoading) => (
          <>
            {/* ── Step 1 — start ─────────────────────────────────────────── */}
            <SignUp.Step name="start">
              <AuthFormShell
                eyebrow="Create account"
                title="Set up an account."
                description="Just an email and a password — that's all we need to get you to the pairing screen."
                footer={
                  <Button variant="link" size="sm" asChild>
                    <Clerk.Link navigate="sign-in">
                      Already have an account?{" "}
                      <span className="text-foreground">Sign in</span>
                    </Clerk.Link>
                  </Button>
                }
              >
                <Clerk.Field name="emailAddress" className="space-y-2">
                  <Clerk.Label asChild>
                    <Label>Email address</Label>
                  </Clerk.Label>
                  <Clerk.Input type="email" required asChild>
                    <Input placeholder="you@example.com" />
                  </Clerk.Input>
                  <Clerk.FieldError className="block text-sm text-destructive" />
                </Clerk.Field>

                <Clerk.Field name="password" className="space-y-2">
                  <Clerk.Label asChild>
                    <Label>Password</Label>
                  </Clerk.Label>
                  <Clerk.Input type="password" required asChild>
                    <Input placeholder="••••••••" />
                  </Clerk.Input>
                  <Clerk.FieldError className="block text-sm text-destructive" />
                </Clerk.Field>

                {/* Captcha mounts here invisibly when needed. The
                    `empty:hidden` keeps it from leaving an empty box. */}
                <SignUp.Captcha className="empty:hidden" />

                <SignUp.Action submit asChild>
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
                </SignUp.Action>
              </AuthFormShell>
            </SignUp.Step>

            {/* ── Step 2 — continue (extra fields if Clerk asks) ─────────── */}
            <SignUp.Step name="continue">
              <AuthFormShell
                eyebrow="One more thing"
                title="Pick a username."
                description="Anything works — it's only used to address you inside the app."
              >
                <Clerk.Field name="username" className="space-y-2">
                  <Clerk.Label asChild>
                    <Label>Username</Label>
                  </Clerk.Label>
                  <Clerk.Input type="text" required asChild>
                    <Input placeholder="someone" />
                  </Clerk.Input>
                  <Clerk.FieldError className="block text-sm text-destructive" />
                </Clerk.Field>

                <SignUp.Action submit asChild>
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
                </SignUp.Action>
              </AuthFormShell>
            </SignUp.Step>

            {/* ── Step 3 — verifications (email_code w/ caret) ───────────── */}
            <SignUp.Step name="verifications">
              <SignUp.Strategy name="email_code">
                <AuthFormShell
                  eyebrow="Verification"
                  title="Check your email."
                  description="Drop the code we just sent below. We'll take it from there."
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
                              "relative flex size-10 items-center justify-center border-y border-r border-input text-sm transition-all first:rounded-l-md first:border-l last:rounded-r-md",
                              {
                                "z-10 ring-2 ring-ring ring-offset-background":
                                  status === "cursor" || status === "selected",
                              },
                            )}
                          >
                            {value}
                            {status === "cursor" && (
                              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                <div className="animate-caret-blink h-4 w-px bg-foreground duration-1000" />
                              </div>
                            )}
                          </div>
                        )}
                      />
                    </div>
                    <Clerk.FieldError className="block text-center text-sm text-destructive" />
                    <div className="text-center">
                      <SignUp.Action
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
                        <Button type="button" variant="link" size="sm">
                          Didn&apos;t receive a code? Resend
                        </Button>
                      </SignUp.Action>
                    </div>
                  </Clerk.Field>

                  <SignUp.Action submit asChild>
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
                  </SignUp.Action>
                </AuthFormShell>
              </SignUp.Strategy>
            </SignUp.Step>
          </>
        )}
      </Clerk.Loading>
    </SignUp.Root>
  );
}
