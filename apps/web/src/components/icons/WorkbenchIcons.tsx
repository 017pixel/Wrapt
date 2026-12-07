import { createElement, type ReactNode, type SVGProps } from "react";

export type IconProps = SVGProps<SVGSVGElement>;
type GlyphNode = readonly (readonly [string, Readonly<Record<string, string | number>>])[];

function IconSvg({ children, viewBox = "0 0 24 24", className, ...props }: IconProps & { children: ReactNode }) {
  const labelled = Boolean(props["aria-label"]);
  return <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet" fill="none" xmlns="http://www.w3.org/2000/svg" shapeRendering="geometricPrecision" className={["app-icon", className].filter(Boolean).join(" ")} aria-hidden={labelled ? undefined : true} focusable="false" {...props}>{children}</svg>;
}

function GlyphIcon({ nodes, accent, style, ...props }: IconProps & { nodes: GlyphNode; accent: string }) {
  return <IconSvg stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" style={{ color: accent, ...style }} {...props}>{nodes.map(([tag, attributes], index) => createElement(tag, { ...attributes, key: index }))}</IconSvg>;
}

export function ProjectIcon(props: IconProps) { return <IconSvg {...props}><path d="M2.75 6.4A2.4 2.4 0 0 1 5.15 4h4.3l2.1 2.25h7.3a2.4 2.4 0 0 1 2.4 2.4v9.95a2.4 2.4 0 0 1-2.4 2.4H5.15a2.4 2.4 0 0 1-2.4-2.4V6.4Z" fill="var(--icon-surface-raised, #262626)" stroke="var(--icon-blue-bright, #79a5df)" strokeWidth="1.7"/><path d="m9.25 11.2-2.1 2 2.1 2M14.75 11.2l2.1 2-2.1 2M12.9 10.5l-1.8 5.4" stroke="var(--icon-green, #4bb38b)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></IconSvg>; }

const activityIconNodes = [["path",{"d":"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"}]] as const;
const errorIconNodes = [["path",{"d":"M12 16h.01"}],["path",{"d":"M12 8v4"}],["path",{"d":"M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z"}]] as const;
const warningIconNodes = [["path",{"d":"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"}],["path",{"d":"M12 9v4"}],["path",{"d":"M12 17h.01"}]] as const;
const terminalIconNodes = [["path",{"d":"m4 17 6-6-6-6"}],["path",{"d":"M12 19h8"}]] as const;
const arrowLeftIconNodes = [["path",{"d":"m12 19-7-7 7-7"}],["path",{"d":"M19 12H5"}]] as const;
const uploadIconNodes = [["path",{"d":"M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"}],["path",{"d":"M12 16V3"}],["path",{"d":"m7 8 5-5 5 5"}]] as const;
const bookmarkIconNodes = [["path",{"d":"M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z"}]] as const;
const servicesIconNodes = [["path",{"d":"M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z"}],["path",{"d":"m7 16.5-4.74-2.85"}],["path",{"d":"m7 16.5 5-3"}],["path",{"d":"M7 16.5v5.17"}],["path",{"d":"M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z"}],["path",{"d":"m17 16.5-5-3"}],["path",{"d":"m17 16.5 4.74-2.85"}],["path",{"d":"M17 16.5v5.17"}],["path",{"d":"M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z"}],["path",{"d":"M12 8 7.26 5.15"}],["path",{"d":"m12 8 4.74-2.85"}],["path",{"d":"M12 13.5V8"}]] as const;
const checkIconNodes = [["path",{"d":"M20 6 9 17l-5-5"}]] as const;
const chevronDownIconNodes = [["path",{"d":"m6 9 6 6 6-6"}]] as const;
const chevronLeftIconNodes = [["path",{"d":"m15 18-6-6 6-6"}]] as const;
const chevronRightIconNodes = [["path",{"d":"m9 18 6-6-6-6"}]] as const;
const clipboardIconNodes = [["rect",{"width":"8","height":"4","x":"8","y":"2","rx":"1","ry":"1"}],["path",{"d":"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"}]] as const;
const clockIconNodes = [["circle",{"cx":"12","cy":"12","r":"10"}],["path",{"d":"M12 6v6h4"}]] as const;
const columnsIconNodes = [["rect",{"width":"18","height":"18","x":"3","y":"3","rx":"2"}],["path",{"d":"M12 3v18"}]] as const;
const commandIconNodes = [["path",{"d":"M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"}]] as const;
const copyIconNodes = [["rect",{"width":"14","height":"14","x":"8","y":"8","rx":"2","ry":"2"}],["path",{"d":"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"}]] as const;
const databaseIconNodes = [["ellipse",{"cx":"12","cy":"5","rx":"9","ry":"3"}],["path",{"d":"M3 5V19A9 3 0 0 0 21 19V5"}],["path",{"d":"M3 12A9 3 0 0 0 21 12"}]] as const;
const downloadIconNodes = [["path",{"d":"M12 15V3"}],["path",{"d":"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"}],["path",{"d":"m7 10 5 5 5-5"}]] as const;
const editIconNodes = [["path",{"d":"M13 21h8"}],["path",{"d":"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"}]] as const;
const eraserIconNodes = [["path",{"d":"M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21"}],["path",{"d":"m5.082 11.09 8.828 8.828"}]] as const;
const externalLinkIconNodes = [["path",{"d":"M15 3h6v6"}],["path",{"d":"M10 14 21 3"}],["path",{"d":"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"}]] as const;
const eyeIconNodes = [["path",{"d":"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"}],["circle",{"cx":"12","cy":"12","r":"3"}]] as const;
const fileIconNodes = [["path",{"d":"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"}],["path",{"d":"M14 2v5a1 1 0 0 0 1 1h5"}]] as const;
const codeFileIconNodes = [["path",{"d":"M4 12.15V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2h-3.35"}],["path",{"d":"M14 2v5a1 1 0 0 0 1 1h5"}],["path",{"d":"m5 16-3 3 3 3"}],["path",{"d":"m9 22 3-3-3-3"}]] as const;
const unknownFileIconNodes = [["path",{"d":"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"}],["path",{"d":"M12 17h.01"}],["path",{"d":"M9.1 9a3 3 0 0 1 5.82 1c0 2-3 3-3 3"}]] as const;
const folderIconNodes = [["path",{"d":"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"}]] as const;
const folderCodeIconNodes = [["path",{"d":"M18 19a5 5 0 0 1-5-5v8"}],["path",{"d":"M9 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v5"}],["circle",{"cx":"13","cy":"12","r":"2"}],["circle",{"cx":"20","cy":"19","r":"2"}]] as const;
const folderOpenIconNodes = [["path",{"d":"m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"}]] as const;
const folderPlusIconNodes = [["path",{"d":"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"}],["path",{"d":"M12 10v6"}],["path",{"d":"M9 13h6"}]] as const;
const folderSearchIconNodes = [["circle",{"cx":"11.5","cy":"12.5","r":"2.5"}],["path",{"d":"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"}],["path",{"d":"M13.3 14.3 15 16"}]] as const;
const folderTreeIconNodes = [["path",{"d":"M20 10a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2.5a1 1 0 0 1-.8-.4l-.9-1.2A1 1 0 0 0 15 3h-2a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1Z"}],["path",{"d":"M20 21a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1h-2.9a1 1 0 0 1-.88-.55l-.42-.85a1 1 0 0 0-.92-.6H13a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1Z"}],["path",{"d":"M3 5a2 2 0 0 0 2 2h3"}],["path",{"d":"M3 3v13a2 2 0 0 0 2 2h3"}]] as const;
const gitBranchIconNodes = [["path",{"d":"M15 6a9 9 0 0 0-9 9V3"}],["circle",{"cx":"18","cy":"6","r":"3"}],["circle",{"cx":"6","cy":"18","r":"3"}]] as const;
const gridIconNodes = [["path",{"d":"M12 3v18"}],["path",{"d":"M3 12h18"}],["rect",{"x":"3","y":"3","width":"18","height":"18","rx":"2"}]] as const;
const inboxIconNodes = [["polyline",{"points":"22 12 16 12 14 15 10 15 8 12 2 12"}],["path",{"d":"M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"}]] as const;
const infoIconNodes = [["circle",{"cx":"12","cy":"12","r":"10"}],["path",{"d":"M12 16v-4"}],["path",{"d":"M12 8h.01"}]] as const;
const layoutPanelIconNodes = [["rect",{"width":"7","height":"18","x":"3","y":"3","rx":"1"}],["rect",{"width":"7","height":"7","x":"14","y":"3","rx":"1"}],["rect",{"width":"7","height":"7","x":"14","y":"14","rx":"1"}]] as const;
const linkIconNodes = [["path",{"d":"M9 17H7A5 5 0 0 1 7 7h2"}],["path",{"d":"M15 7h2a5 5 0 1 1 0 10h-2"}],["line",{"x1":"8","x2":"16","y1":"12","y2":"12"}]] as const;
const listIconNodes = [["path",{"d":"M3 5h.01"}],["path",{"d":"M3 12h.01"}],["path",{"d":"M3 19h.01"}],["path",{"d":"M8 5h13"}],["path",{"d":"M8 12h13"}],["path",{"d":"M8 19h13"}]] as const;
const todoIconNodes = [["path",{"d":"M13 5h8"}],["path",{"d":"M13 12h8"}],["path",{"d":"M13 19h8"}],["path",{"d":"m3 17 2 2 4-4"}],["rect",{"x":"3","y":"4","width":"6","height":"6","rx":"1"}]] as const;
const loaderIconNodes = [["path",{"d":"M21 12a9 9 0 1 1-6.219-8.56"}]] as const;
const fullscreenIconNodes = [["path",{"d":"M8 3H5a2 2 0 0 0-2 2v3"}],["path",{"d":"M21 8V5a2 2 0 0 0-2-2h-3"}],["path",{"d":"M3 16v3a2 2 0 0 0 2 2h3"}],["path",{"d":"M16 21h3a2 2 0 0 0 2-2v-3"}]] as const;
const menuIconNodes = [["path",{"d":"M4 5h16"}],["path",{"d":"M4 12h16"}],["path",{"d":"M4 19h16"}]] as const;
const restoreIconNodes = [["path",{"d":"m14 10 7-7"}],["path",{"d":"M20 10h-6V4"}],["path",{"d":"m3 21 7-7"}],["path",{"d":"M4 14h6v6"}]] as const;
const monitorOffIconNodes = [["path",{"d":"M12 17v4"}],["path",{"d":"M17 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 1.184-1.826"}],["path",{"d":"m2 2 20 20"}],["path",{"d":"M8 21h8"}],["path",{"d":"M8.656 3H20a2 2 0 0 1 2 2v10a2 2 0 0 1-.293 1.042"}]] as const;
const moreIconNodes = [["circle",{"cx":"12","cy":"12","r":"1"}],["circle",{"cx":"19","cy":"12","r":"1"}],["circle",{"cx":"5","cy":"12","r":"1"}]] as const;
const networkIconNodes = [["rect",{"x":"16","y":"16","width":"6","height":"6","rx":"1"}],["rect",{"x":"2","y":"16","width":"6","height":"6","rx":"1"}],["rect",{"x":"9","y":"2","width":"6","height":"6","rx":"1"}],["path",{"d":"M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"}],["path",{"d":"M12 12V8"}]] as const;
const playIconNodes = [["path",{"d":"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"}]] as const;
const plusIconNodes = [["path",{"d":"M5 12h14"}],["path",{"d":"M12 5v14"}]] as const;
const powerIconNodes = [["path",{"d":"M12 2v10"}],["path",{"d":"M18.4 6.6a9 9 0 1 1-12.77.04"}]] as const;
const refreshIconNodes = [["path",{"d":"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"}],["path",{"d":"M21 3v5h-5"}],["path",{"d":"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"}],["path",{"d":"M8 16H3v5"}]] as const;
const rocketIconNodes = [["path",{"d":"M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"}],["path",{"d":"M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09"}],["path",{"d":"M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z"}],["path",{"d":"M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05"}]] as const;
const retryIconNodes = [["path",{"d":"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"}],["path",{"d":"M3 3v5h5"}]] as const;
const searchIconNodes = [["path",{"d":"m21 21-4.34-4.34"}],["circle",{"cx":"11","cy":"11","r":"8"}]] as const;
const sendIconNodes = [["path",{"d":"M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"}],["path",{"d":"m21.854 2.147-10.94 10.939"}]] as const;
const serverIconNodes = [["rect",{"width":"20","height":"8","x":"2","y":"2","rx":"2","ry":"2"}],["rect",{"width":"20","height":"8","x":"2","y":"14","rx":"2","ry":"2"}],["line",{"x1":"6","x2":"6.01","y1":"6","y2":"6"}],["line",{"x1":"6","x2":"6.01","y1":"18","y2":"18"}]] as const;
const shieldIconNodes = [["path",{"d":"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"}],["path",{"d":"m9 12 2 2 4-4"}]] as const;
const sparklesIconNodes = [["path",{"d":"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"}],["path",{"d":"M20 2v4"}],["path",{"d":"M22 4h-4"}],["circle",{"cx":"4","cy":"20","r":"2"}]] as const;
const splitIconNodes = [["path",{"d":"M8 19H5c-1 0-2-1-2-2V7c0-1 1-2 2-2h3"}],["path",{"d":"M16 5h3c1 0 2 1 2 2v10c0 1-1 2-2 2h-3"}],["line",{"x1":"12","x2":"12","y1":"4","y2":"20"}]] as const;
const noteIconNodes = [["path",{"d":"M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z"}],["path",{"d":"M15 3v5a1 1 0 0 0 1 1h5"}]] as const;
const trashIconNodes = [["path",{"d":"M10 11v6"}],["path",{"d":"M14 11v6"}],["path",{"d":"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"}],["path",{"d":"M3 6h18"}],["path",{"d":"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"}]] as const;
const closeIconNodes = [["path",{"d":"M18 6 6 18"}],["path",{"d":"m6 6 12 12"}]] as const;

export function ActivityIcon(props: IconProps) { return <GlyphIcon nodes={activityIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function ErrorIcon(props: IconProps) { return <GlyphIcon nodes={errorIconNodes} accent="var(--icon-red, #cf7478)" {...props}/>; }
export function WarningIcon(props: IconProps) { return <GlyphIcon nodes={warningIconNodes} accent="var(--icon-yellow, #d4a940)" {...props}/>; }
export function ArrowLeftIcon(props: IconProps) { return <GlyphIcon nodes={arrowLeftIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function UploadIcon(props: IconProps) { return <GlyphIcon nodes={uploadIconNodes} accent="var(--icon-green, #4bb38b)" {...props}/>; }
export function BookmarkIcon(props: IconProps) { return <GlyphIcon nodes={bookmarkIconNodes} accent="var(--icon-violet, #8f6bc9)" {...props}/>; }
export function ServicesIcon(props: IconProps) { return <GlyphIcon nodes={servicesIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function CheckIcon(props: IconProps) { return <GlyphIcon nodes={checkIconNodes} accent="var(--icon-green, #4bb38b)" {...props}/>; }
export function ChevronDownIcon(props: IconProps) { return <GlyphIcon nodes={chevronDownIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function ChevronLeftIcon(props: IconProps) { return <GlyphIcon nodes={chevronLeftIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function ChevronRightIcon(props: IconProps) { return <GlyphIcon nodes={chevronRightIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function ClipboardIcon(props: IconProps) { return <GlyphIcon nodes={clipboardIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function ClockIcon(props: IconProps) { return <GlyphIcon nodes={clockIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function ColumnsIcon(props: IconProps) { return <GlyphIcon nodes={columnsIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function CommandIcon(props: IconProps) { return <GlyphIcon nodes={commandIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function CopyIcon(props: IconProps) { return <GlyphIcon nodes={copyIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function DatabaseIcon(props: IconProps) { return <GlyphIcon nodes={databaseIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function DownloadIcon(props: IconProps) { return <GlyphIcon nodes={downloadIconNodes} accent="var(--icon-green, #4bb38b)" {...props}/>; }
export function EditIcon(props: IconProps) { return <GlyphIcon nodes={editIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function EraserIcon(props: IconProps) { return <GlyphIcon nodes={eraserIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function ExternalLinkIcon(props: IconProps) { return <GlyphIcon nodes={externalLinkIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function EyeIcon(props: IconProps) { return <GlyphIcon nodes={eyeIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function FileIcon(props: IconProps) { return <GlyphIcon nodes={fileIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function CodeFileIcon(props: IconProps) { return <GlyphIcon nodes={codeFileIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function UnknownFileIcon(props: IconProps) { return <GlyphIcon nodes={unknownFileIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function FolderIcon(props: IconProps) { return <GlyphIcon nodes={folderIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function FolderCodeIcon(props: IconProps) { return <GlyphIcon nodes={folderCodeIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function FolderOpenIcon(props: IconProps) { return <GlyphIcon nodes={folderOpenIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function FolderPlusIcon(props: IconProps) { return <GlyphIcon nodes={folderPlusIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function FolderSearchIcon(props: IconProps) { return <GlyphIcon nodes={folderSearchIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function FolderTreeIcon(props: IconProps) { return <GlyphIcon nodes={folderTreeIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function GitBranchIcon(props: IconProps) { return <GlyphIcon nodes={gitBranchIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function GridIcon(props: IconProps) { return <GlyphIcon nodes={gridIconNodes} accent="var(--icon-violet, #8f6bc9)" {...props}/>; }
export function InboxIcon(props: IconProps) { return <GlyphIcon nodes={inboxIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function InfoIcon(props: IconProps) { return <GlyphIcon nodes={infoIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function LayoutPanelIcon(props: IconProps) { return <GlyphIcon nodes={layoutPanelIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function LinkIcon(props: IconProps) { return <GlyphIcon nodes={linkIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function ListIcon(props: IconProps) { return <GlyphIcon nodes={listIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function TodoIcon(props: IconProps) { return <GlyphIcon nodes={todoIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function LoaderIcon(props: IconProps) { return <GlyphIcon nodes={loaderIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function FullscreenIcon(props: IconProps) { return <GlyphIcon nodes={fullscreenIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function MenuIcon(props: IconProps) { return <GlyphIcon nodes={menuIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function RestoreIcon(props: IconProps) { return <GlyphIcon nodes={restoreIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function MonitorOffIcon(props: IconProps) { return <GlyphIcon nodes={monitorOffIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function MoreIcon(props: IconProps) { return <GlyphIcon nodes={moreIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function NetworkIcon(props: IconProps) { return <GlyphIcon nodes={networkIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function PlayIcon(props: IconProps) { return <GlyphIcon nodes={playIconNodes} accent="var(--icon-green, #4bb38b)" {...props}/>; }
export function PlusIcon(props: IconProps) { return <GlyphIcon nodes={plusIconNodes} accent="var(--icon-green, #4bb38b)" {...props}/>; }
export function PowerIcon(props: IconProps) { return <GlyphIcon nodes={powerIconNodes} accent="var(--icon-green, #4bb38b)" {...props}/>; }
export function RefreshIcon(props: IconProps) { return <GlyphIcon nodes={refreshIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function RocketIcon(props: IconProps) { return <GlyphIcon nodes={rocketIconNodes} accent="var(--icon-yellow, #d4a940)" {...props}/>; }
export function RetryIcon(props: IconProps) { return <GlyphIcon nodes={retryIconNodes} accent="var(--icon-yellow, #d4a940)" {...props}/>; }
export function SearchIcon(props: IconProps) { return <GlyphIcon nodes={searchIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function SendIcon(props: IconProps) { return <GlyphIcon nodes={sendIconNodes} accent="var(--icon-green, #4bb38b)" {...props}/>; }
export function ServerIcon(props: IconProps) { return <GlyphIcon nodes={serverIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function ShieldIcon(props: IconProps) { return <GlyphIcon nodes={shieldIconNodes} accent="var(--icon-green, #4bb38b)" {...props}/>; }
export function SparklesIcon(props: IconProps) { return <GlyphIcon nodes={sparklesIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function SplitIcon(props: IconProps) { return <GlyphIcon nodes={splitIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function TerminalGlyphIcon(props: IconProps) { return <GlyphIcon nodes={terminalIconNodes} accent="var(--icon-muted, #737373)" {...props}/>; }
export function NoteIcon(props: IconProps) { return <GlyphIcon nodes={noteIconNodes} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
export function TrashIcon(props: IconProps) { return <GlyphIcon nodes={trashIconNodes} accent="var(--icon-red, #cf7478)" {...props}/>; }
export function CloseIcon(props: IconProps) { return <GlyphIcon nodes={closeIconNodes} accent="var(--icon-red, #cf7478)" {...props}/>; }
export function PinIcon(props: IconProps) { return <GlyphIcon nodes={[["path", { d: "M9 4h6l-1 6 2.4 2.4v1.6H12.6V20h-1.2v-6H7.6v-1.6L10 10l-1-6Z" }]]} accent="var(--icon-blue-bright, #79a5df)" {...props}/>; }
