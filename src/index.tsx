import React, { useEffect, useState, useRef } from "react";
import "./styles.css";

export interface UniversalEmbedProps {
  url: string;
  width?: string | number;
  height?: string | number;
  autoAdaptColors?: boolean;
  className?: string;
  onLoad?: () => void;
  onError?: (error: Error) => void;
}

interface EmbedData {
  type:
    | "youtube"
    | "spotify"
    | "soundcloud"
    | "twitter"
    | "facebook"
    | "twitch"
    | "generic"
    | "gif";
  embedUrl?: string;
  title?: string;
  description?: string;
  thumbnail?: string;
  siteName?: string;
  height?: string | number;
  html?: string;
}

const normalizeTwitterUrl = (url: string) =>
  url.replace("x.com", "twitter.com");

const extractYouTubeId = (url: string): string | null => {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
    /youtube\.com\/shorts\/([^&\n?#]+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
};

const extractSpotifyId = (url: string): { type: string; id: string } | null => {
  const match = url.match(
    /spotify\.com\/(track|album|playlist|episode|show)\/([^?&\n]+)/,
  );
  if (!match) return null;
  const id = match[2].split("?")[0];
  return { type: match[1], id };
};

const extractSoundCloudUrl = (url: string): string | null => {
  return url.match(/soundcloud\.com\//) ? url : null;
};

const extractTwitterId = (url: string): string | null => {
  const match = url.match(/(?:twitter\.com|x\.com)\/\w+\/status\/(\d+)/);
  return match ? match[1] : null;
};

const extractTwitchData = (
  url: string,
): { type: "video" | "channel"; id: string } | null => {
  let match = url.match(
    /(?:twitch\.tv\/videos\/|twitch\.tv\/clips\/)([a-zA-Z0-9]+)/,
  );
  if (match) return { type: "video", id: match[1] };
  match = url.match(/twitch\.tv\/([a-zA-Z0-9_]+)(?:\/.*)?$/);
  if (match && !url.includes("/videos/") && !url.includes("/clips/"))
    return { type: "channel", id: match[1] };
  return null;
};

const detectEmbedType = (url: string): EmbedData => {
  const urlLower = url.toLowerCase();

  const ytId = extractYouTubeId(url);
  if (ytId) {
    return {
      type: "youtube",
      embedUrl: `https://www.youtube.com/embed/${ytId}`,
    };
  }

  const spotifyData = extractSpotifyId(url);
  if (spotifyData) {
    const defaultHeight =
      spotifyData.type === "track"
        ? 152
        : spotifyData.type === "playlist"
          ? 352
          : spotifyData.type === "album"
            ? 352
            : 232;
    return {
      type: "spotify",
      embedUrl: `https://open.spotify.com/embed/${spotifyData.type}/${spotifyData.id}?utm_source=generator`,
      height: defaultHeight,
    };
  }

  if (extractSoundCloudUrl(url)) {
    return { type: "soundcloud" };
  }

  const twitterId = extractTwitterId(url);
  if (twitterId) {
    return { type: "twitter", embedUrl: normalizeTwitterUrl(url) };
  }

  const twitchData = extractTwitchData(url);
  if (twitchData) {
    const parentDomain = window.location.hostname;
    if (twitchData.type === "video") {
      return {
        type: "twitch",
        embedUrl: `https://player.twitch.tv/?video=${twitchData.id}&parent=${parentDomain}&autoplay=false`,
      };
    } else if (twitchData.type === "channel") {
      return {
        type: "twitch",
        embedUrl: `https://player.twitch.tv/?channel=${twitchData.id}&parent=${parentDomain}&autoplay=false`,
      };
    }
  }

  if (urlLower.includes("facebook.com")) {
    return { type: "facebook", embedUrl: url };
  }

  if (urlLower.match(/\.(gif)(\?.*)?$/)) {
    return { type: "gif", embedUrl: url };
  }

  if (urlLower.includes("giphy.com")) {
    const match = url.match(/giphy\.com\/(?:gifs|embed)\/([^/?#]+)/);
    const gifId = match ? match[1] : null;
    return {
      type: "gif",
      embedUrl: gifId ? `https://giphy.com/embed/${gifId}` : url,
    };
  }
  return { type: "generic", embedUrl: url };
};

const getAdaptiveColors = (): { bg: string; text: string; border: string } => {
  const computedStyle = window.getComputedStyle(document.body);
  const bgColor = computedStyle.backgroundColor;

  const rgb = bgColor.match(/\d+/g);
  if (rgb) {
    const [r, g, b] = rgb.map(Number);
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
    const isDark = brightness < 128;

    return {
      bg: isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(0, 0, 0, 0.05)",
      text: isDark ? "#f1f1f1" : "#222222",
      border: isDark ? "rgba(255, 255, 255, 0.2)" : "rgba(0, 0, 0, 0.2)",
    };
  }

  return {
    bg: "rgba(0, 0, 0, 0.05)",
    text: "#222222",
    border: "rgba(0, 0, 0, 0.2)",
  };
};

export const Embed: React.FC<UniversalEmbedProps> = ({
  url,
  width = "100%",
  height = "auto",
  autoAdaptColors = true,
  className = "",
  onLoad,
  onError,
}) => {
  const [embedData, setEmbedData] = useState<EmbedData | null>(null);
  const [colors, setColors] = useState(getAdaptiveColors());
  const [metadata, setMetadata] = useState<EmbedData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchSoundCloudEmbed = async (targetUrl: string) => {
    setIsLoading(true);
    try {
      const response = await fetch(
        `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(targetUrl)}`,
      );
      if (!response.ok)
        throw new Error(`SoundCloud oEmbed error: ${response.statusText}`);
      const data = await response.json();
      setMetadata({
        type: "soundcloud",
        html: data.html,
        title: data.title,
        thumbnail: data.thumbnail_url,
      });
      onLoad?.();
    } catch (err) {
      console.error("Failed to fetch SoundCloud oEmbed:", err);
      onError?.(err as Error);
      setMetadata(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setMetadata(null);
    setIsLoading(true);

    const data = detectEmbedType(url);
    setEmbedData(data);

    if (data.type === "soundcloud") {
      fetchSoundCloudEmbed(url);
    } else {
      setIsLoading(false);
      onLoad?.();
    }
  }, [url]);

  useEffect(() => {
    if (embedData?.type === "facebook" && (window as any).FB) {
      (window as any).FB.XFBML.parse();
    }
  }, [embedData]);

  useEffect(() => {
    if (embedData?.type === "twitter") {
      const script = document.createElement("script");
      script.src = "https://platform.twitter.com/widgets.js";
      script.async = true;
      script.charset = "utf-8";
      document.body.appendChild(script);

      return () => {
        if (document.body.contains(script)) {
          document.body.removeChild(script);
        }
      };
    }
    if (embedData?.type === "facebook") {
      const script = document.createElement("script");
      script.src =
        "https://connect.facebook.net/en_US/sdk.js#xfbml=1&version=v15.0";
      script.async = true;
      script.defer = true;
      script.crossOrigin = "anonymous";
      document.body.appendChild(script);

      return () => {
        if (document.body.contains(script)) {
          document.body.removeChild(script);
        }
      };
    }
  }, [embedData]);

  useEffect(() => {
    if (autoAdaptColors) {
      const updateColors = () => setColors(getAdaptiveColors());
      updateColors();

      const observer = new MutationObserver(updateColors);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "style"],
      });

      window.addEventListener("resize", updateColors);

      return () => {
        observer.disconnect();
        window.removeEventListener("resize", updateColors);
      };
    }
  }, [autoAdaptColors]);

  const renderGenericCard = () => {
    const parsed = new URL(url);
    const hostname = parsed.hostname.replace("www.", "");
    const favicon = `https://www.google.com/s2/favicons?domain=${hostname}`;
    const path =
      parsed.pathname === "/" ? "" : parsed.pathname.replace(/^\/+/, "");
    const titleGuess = path ? decodeURIComponent(path).split("/")[0] : hostname;

    const cardTitle = metadata?.title || titleGuess;
    const cardDescription = metadata?.description || url;
    const cardThumbnail = metadata?.thumbnail || favicon;
    const cardSiteName = metadata?.siteName || hostname;

    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="universal-embed-generic-card"
      >
        {cardThumbnail && cardThumbnail !== favicon && (
          <img
            src={cardThumbnail}
            alt=""
            className="universal-embed-thumbnail"
          />
        )}
        <div className="universal-embed-generic-content">
          {cardThumbnail === favicon && favicon && (
            <img src={favicon} alt="" className="universal-embed-favicon" />
          )}
          <div className="universal-embed-title">{cardTitle}</div>
          {cardDescription && (
            <div className="universal-embed-description">{cardDescription}</div>
          )}
          <div className="universal-embed-url">{cardSiteName}</div>
        </div>
      </a>
    );
  };

  const handleIframeLoad = () => {
    onLoad?.();
    setIsLoading(false);
  };

  const renderEmbed = () => {
    if (isLoading && embedData?.type === "soundcloud") {
      return <div className="universal-embed-loading">Загрузка...</div>;
    }

    if (!embedData) return null;

    const embedWidth = typeof width === "number" ? `${width}px` : width;
    const embedHeight = typeof height === "number" ? `${height}px` : height;
    console.log(embedData.embedUrl);
    switch (embedData.type) {
      case "youtube":
      case "twitch":
        return (
          <div
            className="universal-embed-container universal-embed-responsive-video"
            style={{
              width: embedWidth,
              height: embedHeight === "auto" ? undefined : embedHeight,
            }}
          >
            <iframe
              ref={iframeRef}
              title={embedData.type}
              src={embedData.embedUrl}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              onLoad={handleIframeLoad}
              className="universal-embed-iframe"
            />
          </div>
        );

      case "spotify": {
        const resolvedHeight =
          height === "auto" || height === undefined
            ? (embedData.height ?? 352)
            : typeof height === "number"
              ? height.toString()
              : height;

        return (
          <div
            className="universal-embed-container universal-embed-spotify"
            style={{ width: embedWidth, minHeight: resolvedHeight }}
          >
            <iframe
              ref={iframeRef}
              title="Spotify Embed"
              src={embedData.embedUrl}
              height={resolvedHeight}
              allow="autoplay *; clipboard-write *; encrypted-media *; fullscreen *; picture-in-picture *"
              sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
              loading="lazy"
              onLoad={handleIframeLoad}
              className="universal-embed-iframe"
            />
          </div>
        );
      }

      case "soundcloud":
        if (metadata?.html) {
          return (
            <div
              className="universal-embed-container universal-embed-soundcloud"
              style={{
                width: embedWidth,
                height: embedHeight === "auto" ? undefined : embedHeight,
              }}
              dangerouslySetInnerHTML={{ __html: metadata.html }}
            />
          );
        }
        return (
          <div className="universal-embed-loading">Загрузка SoundCloud...</div>
        );

      case "twitter":
        return (
          <blockquote
            className="twitter-tweet"
            data-dnt="true"
            style={{ width: embedWidth }}
          >
            <a href={embedData.embedUrl}>{embedData.embedUrl}</a>
          </blockquote>
        );
      case "facebook":
        return (
          <div
            className="fb-post"
            data-href={embedData.embedUrl}
            data-width={embedWidth}
            style={{ width: embedWidth }}
          />
        );

      case "gif":
        if (embedData.embedUrl?.includes("giphy.com/embed")) {
          return (
            <div
              className="universal-embed-container"
              style={{
                width: embedWidth,
                height: embedHeight === "auto" ? undefined : embedHeight,
              }}
            >
              <iframe
                src={embedData.embedUrl}
                width={embedWidth}
                height={embedHeight === "auto" ? "300" : embedHeight}
                frameBorder="0"
                allowFullScreen
                className="universal-embed-iframe"
                onLoad={handleIframeLoad}
              />
            </div>
          );
        }

        return (
          <div
            className="universal-embed-container"
            style={{
              width: embedWidth,
              height: embedHeight === "auto" ? "auto" : embedHeight,
              display: "flex",
              justifyContent: "center",
            }}
          >
            <img
              src={embedData.embedUrl!}
              alt="GIF"
              style={{
                maxWidth: "100%",
                borderRadius: "var(--universal-embed-radius)",
                display: "block",
              }}
              onLoad={handleIframeLoad}
            />
          </div>
        );

      case "generic":
        return (
          <div
            className="universal-embed-generic-wrapper"
            style={{ width: embedWidth }}
          >
            {renderGenericCard()}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div
      ref={containerRef}
      className={`universal-embed ${className}`}
      style={
        {
          "--embed-bg": colors.bg,
          "--embed-text": colors.text,
          "--embed-border": colors.border,
          width: typeof width === "number" ? `${width}px` : width,
        } as React.CSSProperties
      }
    >
      {renderEmbed()}
    </div>
  );
};
