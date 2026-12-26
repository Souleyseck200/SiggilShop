export const go = (path: string) => {
  location.hash = "/" + path;
};

export const privateAdminRoute = ["s", "g", "l", "7f3c9a2d"].join("");

export const adminPath = (section = "resumen") =>
  `${privateAdminRoute}/${section}`;

export const goAdmin = (section = "resumen") => go(adminPath(section));

export const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt("Copia este enlace", text);
    return false;
  }
};
