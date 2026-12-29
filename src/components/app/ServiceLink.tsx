import { ExternalLink } from "lucide-react";
import { logoAppearance, serviceBrand, serviceGradient, SERVICE_LINK_RADIUS } from "@/lib/service-brand";
import animethemes from "../../../expo/assets/service-logos/animethemes.png";
import applemusic from "../../../expo/assets/service-logos/applemusic.png";
import appletv from "../../../expo/assets/service-logos/appletv.png";
import crunchyroll from "../../../expo/assets/service-logos/crunchyroll.png";
import disneyplus from "../../../expo/assets/service-logos/disneyplus.png";
import hbomax from "../../../expo/assets/service-logos/hbomax.png";
import hidive from "../../../expo/assets/service-logos/hidive.png";
import instagram from "../../../expo/assets/service-logos/instagram.png";
import myanimelist from "../../../expo/assets/service-logos/myanimelist.png";
import netflix from "../../../expo/assets/service-logos/netflix.png";
import paramountplus from "../../../expo/assets/service-logos/paramountplus.png";
import primevideo from "../../../expo/assets/service-logos/primevideo.png";
import spotify from "../../../expo/assets/service-logos/spotify.png";
import tiktok from "../../../expo/assets/service-logos/tiktok.png";
import universalplus from "../../../expo/assets/service-logos/universalplus.png";
import x from "../../../expo/assets/service-logos/x.png";
import youtube from "../../../expo/assets/service-logos/youtube.png";
import youtubemusic from "../../../expo/assets/service-logos/youtubemusic.png";

const serviceLogos: Record<string, string> = {
  animethemes, applemusic, appletv, crunchyroll, disneyplus, hbomax, hidive, instagram, myanimelist, netflix, paramountplus, primevideo, spotify, tiktok, universalplus, x, youtube, youtubemusic,
};
export function ServiceLink({
  url, label, service, accessibilityLabel, stretch = false, compact = false, pirate = false,
}: {
  url: string; label: string; service?: string; accessibilityLabel?: string; stretch?: boolean; compact?: boolean; pirate?: boolean;
}) {
  const brand = serviceBrand(service, url);
  const logo = brand.logo ? serviceLogos[brand.logo] : undefined;
  const appearance = logoAppearance(brand.logo);
  const tileSize = compact ? 26 : 30;
  const glyphSize = appearance?.original || appearance?.wide ? tileSize - 4 : tileSize - 10;
  const [from, to] = serviceGradient(brand.bg);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={accessibilityLabel ?? label}
      className="inline-flex min-w-0 items-center justify-center overflow-hidden font-semibold text-white no-underline transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      style={{
        flex: stretch ? "1 1 0%" : undefined,
        minHeight: 44,
        gap: compact ? 6 : 8,
        padding: compact ? "4px 10px" : "6px 12px",
        border: `1px solid ${brand.color}33`,
        borderRadius: SERVICE_LINK_RADIUS,
        backgroundImage: `linear-gradient(135deg, ${from}, ${to})`,
        color: "#fff",
        fontSize: compact ? 12 : 13,
        lineHeight: 1.25,
      }}
    >
      {pirate ? (
        <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center" style={{ width: tileSize, height: tileSize, borderRadius: 8, backgroundColor: "#111827", fontSize: compact ? 18 : 21 }}>🏴‍☠️</span>
      ) : logo && appearance ? (
        <span
          aria-hidden="true"
          className="inline-flex shrink-0 items-center justify-center overflow-hidden"
          style={{ width: tileSize, height: tileSize, borderRadius: 8, backgroundColor: appearance.tile }}
        >
          {appearance.tint ? (
            // Exact alpha mask of the existing monochrome artwork, not a substitute icon.
            <span style={{
              display: "block", width: glyphSize, height: glyphSize, backgroundColor: appearance.tint,
              maskImage: `url("${logo}")`, maskSize: "contain", maskPosition: "center", maskRepeat: "no-repeat",
              WebkitMaskImage: `url("${logo}")`, WebkitMaskSize: "contain", WebkitMaskPosition: "center", WebkitMaskRepeat: "no-repeat",
            }} />
          ) : <img src={logo} alt="" className="object-contain" style={{ width: glyphSize, height: glyphSize }} />}
        </span>
      ) : null}
      <span className="min-w-0 truncate">{label}</span>
      <ExternalLink aria-hidden="true" className={compact ? "size-3.5 shrink-0" : "size-4 shrink-0"} />
    </a>
  );
}
