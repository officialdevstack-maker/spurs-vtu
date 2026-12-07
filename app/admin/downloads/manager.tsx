"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { btnDanger, btnGhost, btnPrimary, inputClass } from "@/components/admin/modal";
import { APK_MIME, formatBytes, MAX_APK_BYTES, nextAppReleaseVersion, type DownloadVideo, type Release } from "@/lib/downloads";
import type { AppDownloadRewardSettings } from "@/lib/db/app-download-reward";
import { formatWhen } from "@/lib/format";
import {
  addVideo,
  prepareApkUpload,
  removeRelease,
  removeVideo,
  saveDownloadRewardCampaign,
  saveRelease,
  setReleaseActive,
  setVideoActive,
  type DownloadsResult,
} from "./actions";

const card = "rounded-2xl border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-white/5";
const muted = "text-gray-600 dark:text-[#9FB3B7]";

function putFile(url: string, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", APK_MIME);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.onabort = () => reject(new Error("Upload was cancelled"));
    xhr.send(file);
  });
}

export function DownloadsManager({
  releases,
  videos,
  downloadTotals,
  rewardSettings,
  rewardStats,
}: {
  releases: Release[];
  videos: DownloadVideo[];
  downloadTotals: { all: number; active: number };
  rewardSettings: AppDownloadRewardSettings;
  rewardStats: { verified: number; claimed: number };
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState(() => nextAppReleaseVersion(releases[0]?.version ?? null));
  const [notes, setNotes] = useState("");
  const [activate, setActivate] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState("");

  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [rewardEnabled, setRewardEnabled] = useState(rewardSettings.enabled);
  const [rewardClaimCap, setRewardClaimCap] = useState(String(rewardSettings.claimCap));
  const [rewardDuration, setRewardDuration] = useState(String(rewardSettings.durationDays));
  const uploading = progress !== null;

  async function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setUploadError("Choose an APK file.");
      return;
    }
    if (!version.trim() || version.trim().length > 30) {
      setUploadError("Enter a version up to 30 characters.");
      return;
    }
    if (notes.length > 2000) {
      setUploadError("Release notes can be up to 2,000 characters.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".apk") || file.size <= 0 || file.size > MAX_APK_BYTES) {
      setUploadError(`Choose an APK file no larger than ${formatBytes(MAX_APK_BYTES)}.`);
      return;
    }

    setUploadError("");
    setProgress(0);
    try {
      const prepared = await prepareApkUpload({ name: file.name, size: file.size });
      if (!prepared.ok) {
        setUploadError(prepared.error);
        return;
      }

      await putFile(prepared.url, file, setProgress);
      const saved = await saveRelease({ key: prepared.key, version, notes, activate });
      if (!saved.ok) {
        setUploadError(saved.error);
        return;
      }
      if (saved.warning) setUploadError(saved.warning);
      setVersion("");
      setNotes("");
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch {
      setUploadError("The upload failed. Check your connection and storage CORS settings, then try again.");
    } finally {
      setProgress(null);
    }
  }

  function run(action: () => Promise<DownloadsResult>, done?: () => void) {
    setError("");
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        if (result.warning) setError(result.warning);
        done?.();
        router.refresh();
      } catch {
        setError("Could not complete that. Please try again.");
      }
    });
  }

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}

      <section className="grid gap-4 sm:grid-cols-2" aria-label="VTU app download totals">
        <div className={card}>
          <p className={`text-sm ${muted}`}>Downloads for active VTU app APKs</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{downloadTotals.active.toLocaleString()}</p>
        </div>
        <div className={card}>
          <p className={`text-sm ${muted}`}>All VTU app APK downloads</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{downloadTotals.all.toLocaleString()}</p>
        </div>
        <p className={`text-sm ${muted} sm:col-span-2`}>Counts are download requests for the VTU Android app, not confirmed installs. Per-release counts and status are listed below.</p>
      </section>

      <section className={card}>
        <h2 className="font-semibold">1GB app download reward</h2>
        <p className={`mt-1 text-sm ${muted}`}>
          Customers verify the official app, complete a successful in-app purchase, then claim one 1GB data bundle
          for their registered phone.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-gray-200 p-4 dark:border-white/10">
            <p className={`text-sm ${muted}`}>Verified app users</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{rewardStats.verified.toLocaleString()}</p>
          </div>
          <div className="rounded-xl border border-gray-200 p-4 dark:border-white/10">
            <p className={`text-sm ${muted}`}>Rewards reserved or delivered</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {rewardStats.claimed.toLocaleString()} / {rewardSettings.claimCap.toLocaleString()}
            </p>
          </div>
        </div>
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            run(() =>
              saveDownloadRewardCampaign({
                enabled: rewardEnabled,
                claimCap: Number(rewardClaimCap),
                durationDays: Number(rewardDuration),
              }),
            );
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Maximum reward claims</span>
              <input
                className={inputClass()}
                type="number"
                min={1}
                max={1_000_000}
                step={1}
                required
                value={rewardClaimCap}
                onChange={(event) => setRewardClaimCap(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Campaign duration (days)</span>
              <input
                className={inputClass()}
                type="number"
                min={1}
                max={365}
                step={1}
                required
                value={rewardDuration}
                onChange={(event) => setRewardDuration(event.target.value)}
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={rewardEnabled}
              onChange={(event) => setRewardEnabled(event.target.checked)}
            />
            Enable the campaign
          </label>
          {rewardSettings.endsAt && (
            <p className={`text-sm ${muted}`}>
              Current campaign window ends {formatWhen(rewardSettings.endsAt)}. Disable and re-enable to start a new
              window; customers can still claim only once.
            </p>
          )}
          <p className={`text-sm ${muted}`}>
            App verification also needs Firebase App Check configured on the server with
            <code className="mx-1">FIREBASE_SERVICE_ACCOUNT_JSON</code> and
            <code className="mx-1">FIREBASE_APP_CHECK_APP_ID</code>. Set up App Check for the app in Firebase Console
            before enabling.
          </p>
          <button type="submit" className={btnPrimary} disabled={pending}>
            {pending ? "Saving..." : "Save reward campaign"}
          </button>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-white/10 dark:bg-white/5">
        {releases.length === 0 ? (
          <p className={`p-6 text-sm ${muted}`}>No versions uploaded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-gray-100 text-xs uppercase tracking-wide text-gray-600 dark:bg-white/5 dark:text-[#9FB3B7]">
                <tr>
                  <th className="px-5 py-3">Version</th>
                  <th className="px-5 py-3">Size</th>
                  <th className="px-5 py-3">Downloads</th>
                  <th className="px-5 py-3">Uploaded</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-white/10">
                {releases.map((release) => (
                  <tr key={release.id}>
                    <td className="px-5 py-3 font-medium">{release.version}</td>
                    <td className="px-5 py-3">{formatBytes(release.fileSize)}</td>
                    <td className="px-5 py-3 tabular-nums">{release.downloads}</td>
                    <td className="whitespace-nowrap px-5 py-3">{formatWhen(release.createdAt)}</td>
                    <td className="px-5 py-3">{release.active ? "Published" : "Hidden"}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className={btnGhost}
                          disabled={pending}
                          onClick={() => run(() => setReleaseActive(release.id, !release.active))}
                        >
                          {release.active ? "Hide" : "Publish"}
                        </button>
                        <button
                          type="button"
                          className={btnDanger}
                          disabled={pending}
                          onClick={() => {
                            if (confirm(`Delete version ${release.version}? The file is removed too.`)) {
                              run(() => removeRelease(release.id));
                            }
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={card}>
        <h2 className="font-semibold">Upload a new version</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">APK file</span>
            <input
              ref={fileRef}
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              disabled={uploading}
              className={inputClass()}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Version</span>
            <input
              className={inputClass()}
              value={version}
              maxLength={30}
              placeholder="1.0.01"
              onChange={(event) => setVersion(event.target.value)}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-sm font-medium">What&apos;s new</span>
            <textarea
              className={inputClass()}
              rows={3}
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={activate} onChange={(event) => setActivate(event.target.checked)} />
          Mark this S3 release as active
        </label>
        {uploading && (
          <div className="mt-4" role="status" aria-live="polite">
            <div className="h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-white/10">
              <div className="h-full bg-[#F2B632] transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className={`mt-1 text-xs ${muted}`}>
              {progress === 100 ? "Saving..." : `Uploading ${progress}%`}
            </p>
          </div>
        )}
        {uploadError && <p role="alert" className="mt-4 text-sm text-[#C8432B]">{uploadError}</p>}
        <div className="mt-4">
          <button type="button" className={btnPrimary} disabled={uploading} onClick={upload}>
            {uploading ? "Uploading..." : "Upload APK"}
          </button>
        </div>
      </section>

      <section className={card}>
        <h2 className="font-semibold">Help videos</h2>
        <p className={`mt-1 text-sm ${muted}`}>Paste a YouTube link. Videos show on the download page in the order added.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Title</span>
            <input
              className={inputClass()}
              value={title}
              maxLength={100}
              placeholder="How to install the app"
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">YouTube link</span>
            <input
              className={inputClass()}
              value={link}
              placeholder="https://youtu.be/..."
              onChange={(event) => setLink(event.target.value)}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-sm font-medium">Short description (optional)</span>
            <input
              className={inputClass()}
              value={description}
              maxLength={300}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
        </div>
        <div className="mt-4">
          <button
            type="button"
            className={btnPrimary}
            disabled={pending}
            onClick={() =>
              run(
                () => addVideo({ title, link, description }),
                () => {
                  setTitle("");
                  setLink("");
                  setDescription("");
                },
              )
            }
          >
            {pending ? "Saving..." : "Add video"}
          </button>
        </div>
        {videos.length > 0 && (
          <ul className="mt-6 divide-y divide-gray-200 dark:divide-white/10">
            {videos.map((video) => (
              <li key={video.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {video.title}
                    {!video.active && <span className={`ml-2 text-xs ${muted}`}>(hidden)</span>}
                  </p>
                  <p className={`font-mono text-xs ${muted}`}>{video.youtubeId}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={btnGhost}
                    disabled={pending}
                    onClick={() => run(() => setVideoActive(video.id, !video.active))}
                  >
                    {video.active ? "Hide" : "Show"}
                  </button>
                  <button
                    type="button"
                    className={btnDanger}
                    disabled={pending}
                    onClick={() => run(() => removeVideo(video.id))}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
