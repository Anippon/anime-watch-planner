import { serviceBrand } from "@/lib/service-brand";
import appleMusic from "../../../expo/assets/service-logos/applemusic.png";
import appleTv from "../../../expo/assets/service-logos/appletv.png";
import crunchyroll from "../../../expo/assets/service-logos/crunchyroll.png";
import hboMax from "../../../expo/assets/service-logos/hbomax.png";
import instagram from "../../../expo/assets/service-logos/instagram.png";
import myAnimeList from "../../../expo/assets/service-logos/myanimelist.png";
import netflix from "../../../expo/assets/service-logos/netflix.png";
import paramountPlus from "../../../expo/assets/service-logos/paramountplus.png";
import spotify from "../../../expo/assets/service-logos/spotify.png";
import tiktok from "../../../expo/assets/service-logos/tiktok.png";
import xLogo from "../../../expo/assets/service-logos/x.png";
import youtube from "../../../expo/assets/service-logos/youtube.png";
import youtubeMusic from "../../../expo/assets/service-logos/youtubemusic.png";

const serviceLogos: Record<string, string> = {
  applemusic: appleMusic, appletv: appleTv, crunchyroll,
  hbomax: hboMax, instagram, myanimelist: myAnimeList,
  netflix, paramountplus: paramountPlus, spotify, tiktok,
  x: xLogo, youtube, youtubemusic: youtubeMusic,
};
const monochrome = new Set([
  "applemusic", "appletv", "crunchyroll", "hbomax", "instagram", "myanimelist",
  "netflix", "paramountplus", "spotify", "tiktok", "x", "youtube", "youtubemusic",
]);

export function ServiceLink({
  url, label, service, accessibilityLabel, stretch = false, compact = false,
}: {
  url: string; label: string; service?: string; accessibilityLabel?: string; stretch?: boolean; compact?: boolean;
}) {
  const brand = serviceBrand(service, url);
  const logo = brand.logo ? serviceLogos[brand.logo] : undefined;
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
        border: `1px solid ${brand.color}88`,
        borderRadius: 12,
        backgroundImage: `linear-gradient(135deg, ${brand.bg}, #191820)`,
        color: "#fff",
        fontSize: compact ? 12 : 13,
        lineHeight: 1.25,
      }}
    >
      {logo ? (
        <img
          src={logo}
          alt=""
          aria-hidden="true"
          className="h-[18px] w-[18px] shrink-0 object-contain"
          style={{ filter: monochrome.has(brand.logo ?? "") ? "brightness(0) invert(1)" : undefined }}
        />
      ) : null}
      <span className="min-w-0 truncate">{label}</span>
    </a>
  );
}
