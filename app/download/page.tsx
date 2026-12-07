import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { Download, ShieldCheck, Smartphone } from "lucide-react";
import { listVideos } from "@/lib/db/downloads";
import { formatBytes } from "@/lib/downloads";

export const metadata: Metadata = {
  title: "Download the app | Spur VTU",
  description: "Download the Spur VTU Android app and watch short guides on installing and using it.",
  alternates: { canonical: "/download" },
};

const INSTALL_STEPS = [
  "Tap Download and wait for the file to finish.",
  "Open the downloaded file. If Android warns you, tap Settings and allow installs from your browser.",
  "Tap Install, then open Spur VTU and log in with your Spurs account.",
];

export default async function DownloadPage() {
  await connection();
  const [videos, apkSize] = await Promise.all([
    listVideos(true),
    stat(join(process.cwd(), "public", "downloads", "spur-vtu.apk"))
      .then((file) => file.size)
      .catch((error: unknown) => {
        console.error("[download] Could not read public APK size", error);
        return null;
      }),
  ]);

  return (
    <main className="min-h-dvh bg-white text-[#12343B] dark:bg-[#0B1B1F] dark:text-[#EEF3F4]">
      <div className="mx-auto max-w-4xl space-y-10 px-4 py-12 sm:px-6">
        <header>
          <Link href="/" className="text-sm font-medium underline underline-offset-4">Spur VTU</Link>
          <h1 className="mt-4 font-[family-name:var(--font-display)] text-4xl font-bold tracking-tight">
            Get the Android app
          </h1>
          <p className="mt-2 text-gray-600 dark:text-[#9FB3B7]">
            Buy airtime, data, cable TV and electricity from your phone.
          </p>
        </header>

        <section className="rounded-2xl border border-gray-200 bg-gray-100 p-6 dark:border-white/10 dark:bg-white/5">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#F2B632] text-[#12343B]">
                <Smartphone className="size-6" aria-hidden="true" />
              </span>
              <div>
                <p className="font-[family-name:var(--font-display)] text-xl font-bold">Spur VTU for Android</p>
                <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">
                  Download the latest app for your device.
                  {apkSize !== null ? ` APK size: ${formatBytes(apkSize)}.` : " APK size is currently unavailable."}
                </p>
              </div>
            </div>
            <a
              href="/download/apk/current"
              download="spur-vtu.apk"
              className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#F2B632] px-6 text-base font-semibold text-[#12343B] outline-none transition-colors hover:bg-[#E5A720] focus-visible:ring-2 focus-visible:ring-[#12343B] sm:w-auto"
            >
              <Download className="size-5" aria-hidden="true" />
              Download APK
            </a>
          </div>
        </section>

        <section aria-labelledby="install-heading">
          <h2 id="install-heading" className="font-[family-name:var(--font-display)] text-2xl font-bold">
            How to install
          </h2>
          <ol className="mt-4 space-y-3">
            {INSTALL_STEPS.map((step, index) => (
              <li key={step} className="flex gap-3 text-sm">
                <span
                  aria-hidden="true"
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-[#F2B632] font-bold text-[#12343B]"
                >
                  {index + 1}
                </span>
                <span className="pt-1">{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 flex items-start gap-2 text-sm text-gray-600 dark:text-[#9FB3B7]">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#1E8E4F] dark:text-[#4CC38A]" aria-hidden="true" />
            Only download the app from this page. Android shows a warning for any app installed outside Google Play.
          </p>
        </section>

        {videos.length > 0 && (
          <section aria-labelledby="videos-heading">
            <h2 id="videos-heading" className="font-[family-name:var(--font-display)] text-2xl font-bold">
              Watch and learn
            </h2>
            <ul className="mt-4 grid gap-6 sm:grid-cols-2">
              {videos.map((video) => (
                <li key={video.id}>
                  <div className="aspect-video overflow-hidden rounded-xl border border-gray-200 bg-black dark:border-white/10">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}`}
                      title={video.title}
                      loading="lazy"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allow="encrypted-media; picture-in-picture; fullscreen"
                      allowFullScreen
                      className="size-full"
                    />
                  </div>
                  <h3 className="mt-3 font-semibold">{video.title}</h3>
                  {video.description && (
                    <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">{video.description}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
