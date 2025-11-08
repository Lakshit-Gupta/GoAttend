"use client";
import { Card } from "@/components/ui/card";
import { User } from "@/generated/prisma";
import SignOutButton from "./SignOutButton";

export default function UserDetail({ userData }: { userData: User }) {
  const hasData = userData && Object.keys(userData).length > 0;

  if (!hasData) return null;

  return (
    <Card className="w-[80%] max-w-80 mx-auto !gap-0 p-6 m-4 border rounded-lg shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold mb-4">User Details</h2>
        <SignOutButton />
      </div>

      <div className="space-y-3">
        <div>
          <span className="font-medium text-primary">Email:</span>
          <span className="text-sm text-primary font-bold ml-3">
            {userData.email}
          </span>
        </div>

        <div>
          <span className="font-medium text-primary">Automation Status:</span>
          {userData.inUse && userData.allowed ? (
            <span className="text-xs px-2 py-1 rounded-full bg-green-100 text-green-800 ml-5 font-mono">
              Active
            </span>
          ) : userData.inUse && !userData.allowed ? (
            <div className="mt-1">
              <span className="text-xs px-2 py-1 rounded-full bg-yellow-100 text-yellow-800 font-mono">
                Waiting for Approval
              </span>
            </div>
          ) : (
            <span className="text-xs px-2 py-1 rounded-full bg-red-100 text-red-800 ml-5 font-mono">
              Inactive
            </span>
          )}
        </div>

        {/* <div>
          <span className="font-medium text-primary">Notification:</span>
          {userData.getNotification ? (
            <>
              {(userData.whatsappNotification ||
                userData.emailNotification) && (
                <span className="inline-flex flex-wrap gap-1 ml-5">
                  {userData.whatsappNotification && (
                    <span className="text-xs px-2 py-1 rounded-full bg-green-100 text-green-800 font-mono">
                      WhatsApp
                    </span>
                  )}
                  {userData.emailNotification && (
                    <span className="text-xs px-2 py-1 rounded-full bg-blue-100 text-blue-800 font-mono">
                      Email
                    </span>
                  )}
                </span>
              )}
              {!userData.whatsappNotification &&
                !userData.emailNotification && (
                  <div className="mt-1">
                    <span className="text-xs px-2 py-1 rounded-full bg-yellow-100 text-yellow-800 font-mono">
                      No methods allowed yet
                    </span>
                  </div>
                )}
            </>
          ) : (
            <span className="text-xs px-2 py-1 rounded-full bg-red-100 text-red-800 ml-5 font-mono">
              Off
            </span>
          )}
        </div> */}

        {userData.cookie && (
          <div>
            <span className="font-medium text-primary">Session Status:</span>
            <span className="text-xs px-2 py-1 rounded-full bg-blue-100 text-blue-800 ml-5 font-mono">
              Connected
            </span>
          </div>
        )}
      </div>
    </Card>
  );
}
