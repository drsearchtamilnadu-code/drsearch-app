import { useColorScheme } from "react-native";

// Placeholder DR.SEARCH palette until the official logo and colours are supplied.
const brand = { primary: "#1463FF", accent: "#12B5A6", danger: "#E5484D", warning: "#F5A524", success: "#30A46C" };

const light = { ...brand, bg: "#F6F8FC", card: "#FFFFFF", text: "#0B1F3A", muted: "#5B6B82", border: "#E3E8F0" };
const dark = { ...brand, bg: "#070F1E", card: "#0F1B2E", text: "#EEF3FB", muted: "#93A3BA", border: "#1F2D44" };

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === "dark" ? dark : light);
