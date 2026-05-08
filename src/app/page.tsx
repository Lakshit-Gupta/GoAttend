import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import UserForm from "@/components/UserForm";
import UserDetail from "@/components/UserDetail";
import { TelegramSettings } from "@/components/TelegramSettings";
import QrScanButton from "@/components/QrScanButton";
import AdminWarmupButton from "@/components/AdminWarmupButton";
import GenerateMasterKey from "@/components/admin/GenerateMasterKey";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { userId: clerkId } = await auth();

  let user = null;
  if (clerkId) {
    user = await prisma.user.findUnique({ where: { clerkId } });
  }

  const isAdmin = user?.isAdmin ?? false;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center">
      {/* Admin Controls - Only visible to admins */}
      {isAdmin && (
        <div className="fixed top-4 right-4 z-50 flex flex-col items-end gap-2">
          <AdminWarmupButton />
          <GenerateMasterKey />
        </div>
      )}

      <UserForm userData={user} />
      {user && <UserDetail userData={user} />}
      {user && (
        <div className="w-[80%] max-w-80 mx-auto m-4">
          <TelegramSettings
            user={{
              telegramChatId: user.telegramChatId,
              telegramNotification: user.telegramNotification,
            }}
          />
        </div>
      )}
      <div className="fixed bottom-4 right-4 z-50">
        <QrScanButton />
      </div>
    </main>
  );
}
