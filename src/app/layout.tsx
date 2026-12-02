import "@/styles/globals.css";

import { type Metadata, type Viewport } from "next";
import { Sora, Manrope } from "next/font/google";
import { Providers } from "./providers";

// Self-hosted (no CDN) — Sora for display headings, Manrope for body text.
const sora = Sora({
	subsets: ["latin"],
	weight: ["500", "600", "700"],
	variable: "--font-sora",
	display: "swap",
});
const manrope = Manrope({
	subsets: ["latin"],
	weight: ["400", "500", "600", "700"],
	variable: "--font-manrope",
	display: "swap",
});

export const metadata: Metadata = {
	applicationName: "Budgety",
	title: { default: "Budgety", template: "%s | Budgety" },
	description: "Track your money across purpose-based spaces.",
	manifest: "/manifest.webmanifest",
	icons: {
		icon: "/favicon.ico",
		apple: "/apple-touch-icon.png",
	},
	appleWebApp: {
		capable: true,
		statusBarStyle: "default",
		title: "Budgety",
	},
	other: {
		"mobile-web-app-capable": "yes",
	},
};

export const viewport: Viewport = {
	width: "device-width",
	initialScale: 1,
	maximumScale: 1,
	viewportFit: "cover",
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#eef1f8" },
		{ media: "(prefers-color-scheme: dark)", color: "#0e1322" },
	],
};

// Keep in sync with THEME_STORAGE_KEY in src/context/ThemeContext.ts.
// Runs before the bundle loads so a dark-mode user never sees a light flash.
const themeScript = `try{if(localStorage.getItem("budgety:theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	return (
		// suppressHydrationWarning: the script above mutates <html>'s className
		// before React hydrates, which would otherwise warn on every load.
		<html
			lang="en"
			suppressHydrationWarning
			className={`${sora.variable} ${manrope.variable}`}>
			<head>
				<script dangerouslySetInnerHTML={{ __html: themeScript }} />
			</head>
			<body>
				<Providers>{children}</Providers>
			</body>
		</html>
	);
}
