import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Locale = "es" | "fr";

const labels: Record<Locale, Record<string, string>> = {
  es: {
    home: "Inicio", shop: "Tienda", bag: "Bolsa", favorites: "Favoritos", orders: "Pedidos",
    admin: "Administración", adminLogin: "Acceso administrador", email: "Correo electrónico",
    password: "Contraseña", continue: "Continuar", verify: "Verificar código", code: "Código de autenticación",
    signOut: "Cerrar sesión", language: "Idioma", backStore: "Volver a la tienda",
    search: "Buscar", addFavorite: "Añadir a favoritos", removeFavorite: "Quitar de favoritos",
    noProducts: "Todavía no hay prendas disponibles.", seeStore: "Ver toda la tienda",
    followOrder: "Seguir pedido", shippingConditions: "Envíos y condiciones", withdraw: "Solicitar una devolución",
    privacy: "Privacidad", unavailablePage: "Página no disponible", catalogUnavailable: "No se pudo cargar el catálogo. Inténtalo de nuevo.",
    favoritesEmpty: "Todavía no tienes prendas guardadas.", ordersEmpty: "No hay pedidos disponibles para esta tienda.",
    ordersAwaitingCheckout: "El historial de pedidos estará disponible cuando se active el pago seguro.",
    filters: "Filtros", sortLatest: "Más recientes", sortPriceLow: "Menor precio", sortPriceHigh: "Mayor precio",
    allSizes: "Todas las tallas", maxPrice: "Precio máximo", immediateStock: "Solo envío inmediato",
    showProducts: "Ver prendas", reset: "Restablecer", checkout: "Entrega y pago", delivery: "Entrega",
    total: "Total", paymentUnavailable: "Pago no disponible todavía", paymentPending: "El pago se activará cuando se configure la página segura de Stripe.",
    noPersonalData: "No se crea ningún pedido ni se solicita información personal en esta pantalla.",
    checkoutUnavailable: "El pago seguro todavía no está configurado. Tu bolsa permanece guardada en este dispositivo.",
    paymentReturnPending: "Este enlace no puede confirmar el estado de una transacción. El regreso desde Stripe estará disponible después de conectar el servicio de confirmación seguro.",
    orderReadUnavailable: "Tu rol no permite consultar los pedidos.", orderManagement: "Gestión de pedidos", orderNumber: "Pedido", customer: "Cliente", date: "Fecha", amount: "Total",
    status: "Estado", allStatuses: "Todos los estados", searchOrders: "Buscar por número, cliente o producto", deliveries: "Entregas",
    loadingOrders: "Cargando pedidos…", ordersLoadError: "No se pudieron cargar los pedidos desde Supabase.",
    noOrders: "Aún no hay pedidos registrados.", roleReadOnly: "Tu rol puede consultar las órdenes, pero no cambiar su estado.",
    orderDetail: "Detalle del pedido", address: "Dirección de entrega", phone: "Teléfono", items: "Artículos",
    subtotal: "Subtotal", discount: "Descuento", updateStatus: "Actualizar estado", updating: "Actualizando…",
    dashboard: "Panel de control", products: "Productos", delivered: "Entregados", lowStock: "Stock bajo",
    salesReport: "Ventas confirmadas", lastDays: "Últimos {days} días", noSales: "Sin ventas confirmadas en este período.",
    bestSelling: "Más vendidos", inCatalog: "En catálogo", unitsSold: "Unidades vendidas", previous: "Anterior", next: "Siguiente",
    salesUnavailable: "Las métricas de pedidos no están disponibles para este rol.", categoryEmpty: "No hay categorías activas.",
    shippingInfoPending: "La información definitiva de envío y devolución se publicará cuando estén configuradas las condiciones de la tienda.",
    privacyInfo: "Los favoritos y la bolsa se guardan en este dispositivo. Las visitas solo se registran si aceptas la medición.",
    acceptAnalytics: "Aceptar medición", rejectAnalytics: "Rechazar", noTracking: "El seguimiento de pedidos se habilitará junto con el pago seguro.",
    orderAwaitingPayment: "Pendiente de pago", paid: "Pagado", review: "En revisión", preparing: "Preparando", packed: "Empaquetado",
    in_transit: "En camino", arrived: "Llegó", delivered_status: "Entregado", cancelled: "Cancelado", returned: "Devuelto",
    stock: "Disponible", atelier: "Bajo pedido", sku: "Referencia", size: "Talla", color: "Color", customerName: "Nombre del cliente",
    adminOrderTitle: "Pedidos de la tienda", orderStatusNoChange: "No hay una siguiente etapa disponible para este pedido.",
    statusUpdateError: "No se pudo actualizar el pedido. Comprueba tu rol y vuelve a intentarlo.", statusUpdated: "Estado del pedido actualizado.",
    paidOnlyMetrics: "Solo se contabilizan pedidos con pago confirmado.", adminCatalogSubtitle: "Catalogo conectado a Supabase con acceso por roles.",
    categories: "Categorías", settings: "Ajustes", refresh: "Actualizar", noResults: "No hay resultados con estos filtros.",
    adminBack: "Volver a la tienda", signedOut: "Sesión cerrada", contact: "Contacto",
    save: "Guardar", newProduct: "Nuevo producto", searchProduct: "Buscar producto", editProduct: "Editar producto",
    toggleProduct: "Cambiar visibilidad", deleteProduct: "Eliminar producto", publishedLabel: "Publicado", hiddenLabel: "Oculto",
    noProductsAdmin: "No hay productos. Añade los artículos reales en Supabase para publicarlos.",
    archiveQuestion: "¿Retirar el producto?", archiveInfo: "El producto se archivará en Supabase. Las líneas de pedido existentes se conservan.",
    confirmArchive: "Confirmar archivo", productBusy: "Hay un pedido en curso. Oculta el producto en lugar de eliminarlo.",
    newCategory: "Nueva categoría", editCategory: "Editar", saveCategory: "Guardar", invalidCategory: "El nombre está vacío o ya existe.",
    reassignCategory: "Reasigna los productos antes de borrar esta categoría.", noProductsInCategory: "Todavía no hay categorías activas.",
    deliverySpain: "Entrega · España", shippingFee: "Gastos de envío (€)", freeShippingLimit: "Envío gratis desde (€)",
    externalPaymentsOff: "Los pagos y notificaciones externas permanecerán desactivados hasta su configuración.",
    savedSupabase: "Guardado en Supabase.", heroTitle: "Portadas de la tienda", heroSubtitle: "Textos, imágenes y orden guardados en Supabase",
    addHero: "Añadir imagen", publishedHero: "Publicada", hiddenHero: "Oculta", noHero: "Todavía no hay portadas publicadas.",
    editHero: "Editar portada", heroImage: "Imagen de portada", linkedProduct: "Producto enlazado", noLinkedProduct: "Ningún producto enlazado",
    publishHero: "Publicar portada", saveSupabase: "Guardar en Supabase", removeHero: "Quitar esta portada",
    productIdentity: "Identidad", productDetails: "Tejido, medidas, seguridad y SEO", gallery: "Galería", variantsAvailability: "Variantes y disponibilidad",
    nameSpanish: "Nombre en español", nameFrench: "Nombre en francés", priceWithTax: "Precio con IVA (€)",
    descSpanish: "Descripción en español", descFrench: "Descripción en francés", uploadImageError: "Imagen no válida. Usa JPG, PNG o WebP de hasta 12 MB.",
    requiredProductFields: "Añade los nombres en español y francés, el precio, las fotos y las variantes.",
    duplicateVariants: "Revisa las referencias y elimina las combinaciones duplicadas.", productComplianceFields: "Completa los datos de conformidad y configura existencias o fabricación bajo pedido antes de publicar.",
    composition: "Composición", weightPerArea: "Gramaje (g/m²)", care: "Cuidados", origin: "Origen", manufacturer: "Fabricante",
    manufacturerAddress: "Dirección del fabricante", manufacturerContact: "Contacto electrónico", euResponsible: "Responsable UE",
    security: "Seguridad", collection: "Colección", season: "Temporada", printTechnique: "Técnica de impresión",
    packedWeight: "Peso embalado (g)", dimensions: "Dimensiones", photoAlt: "Texto alternativo de las fotos",
    seoTitle: "Título SEO", seoDescription: "Descripción SEO", coverPhoto: "Portada", removePhoto: "Quitar foto",
    swatch: "Muestra", inventory: "Existencias", lowThreshold: "Umbral bajo",
    productionDays: "Días de preparación", workshopQuota: "Cupo del taller", madeToOrder: "Fabricar cuando se agote",
    gallerySelect: "Galería", deleteVariant: "Eliminar variante", addVariant: "Añadir variante", publishedStatus: "Publicado",
    shipment: "Expedición", carrier: "Transportista", serviceName: "Servicio de entrega", trackingNumber: "Número de seguimiento", externalReference: "Referencia externa",
    shipmentStatus: "Estado del envío", loadingShipment: "Cargando envío…", shipmentLoadError: "No se pudo cargar el envío.", shipmentSaved: "Envío guardado.", shipmentSaveError: "No se pudo guardar el envío.", saveShipment: "Guardar envío",
    loading: "Cargando…", adminNotConfigured: "Supabase no está configurado", adminDenied: "Acceso de administrador no autorizado",
    roleDeniedInfo: "Esta cuenta no tiene un rol SIGGIL activo. Contacta con la persona propietaria de la tienda.",
    heroTitleEs: "Título en español", heroTitleFr: "Título en francés", heroSubtitleEs: "Subtítulo en español", heroSubtitleFr: "Subtítulo en francés",
    heroButtonEs: "Botón en español", heroButtonFr: "Botón en francés", invalidHeroImage: "Imagen no válida. Usa JPG, PNG o WebP de hasta 12 MB.",
    loginBrandHeadline: "La tienda, entre bastidores.", loginBrandDescription: "Acceso protegido a las colecciones, pedidos y ajustes de la tienda.",
    confirmPassword: "Confirmar contraseña", createOwner: "Crear cuenta de propietario", alreadyHaveAccount: "Ya tengo una cuenta", createFirstOwner: "Crear la primera cuenta de propietario",
    ownerSignupNotice: "La solicitud se ha enviado. Revisa el correo de la dirección propietaria, confirma el enlace y vuelve a iniciar sesión.",
    ownerOnlyEmail: "La primera cuenta está reservada para el correo del propietario configurado.", ownerEmailInvalid: "Supabase ha rechazado la dirección. Comprueba que sea válida y que su dominio tenga DNS público activo.", weakPassword: "Usa una contraseña de al menos 12 caracteres y confírmala.", sessionExpired: "La sesión ha caducado. Vuelve a iniciar sesión.", roleDisabled: "El rol de esta cuenta está desactivado.",
    loginFailed: "No se pudo iniciar sesión.", invalidCode: "El código no es válido.",
    passwordOnlyAdmin: "Acceso admin protegido por contrasena y rol propietario.",
        envMissing: "Faltan las variables de entorno del proyecto.", checkingAccess: "Verificando la sesión y los permisos.",
  },
  fr: {
    home: "Accueil", shop: "Boutique", bag: "Panier", favorites: "Favoris", orders: "Commandes",
    admin: "Administration", adminLogin: "Connexion administrateur", email: "Adresse e-mail",
    password: "Mot de passe", continue: "Continuer", verify: "Vérifier le code", code: "Code d'authentification",
    signOut: "Se déconnecter", language: "Langue", backStore: "Retour à la boutique",
    search: "Rechercher", addFavorite: "Ajouter aux favoris", removeFavorite: "Retirer des favoris",
    noProducts: "Aucun vêtement n’est disponible pour le moment.", seeStore: "Voir toute la boutique",
    followOrder: "Suivre la commande", shippingConditions: "Livraison et conditions", withdraw: "Demander un retour",
    privacy: "Confidentialité", unavailablePage: "Page indisponible", catalogUnavailable: "Le catalogue n’a pas pu être chargé. Réessaie.",
    favoritesEmpty: "Tu n’as encore enregistré aucun vêtement.", ordersEmpty: "Aucune commande n’est disponible pour cette boutique.",
    ordersAwaitingCheckout: "L’historique des commandes sera disponible après l’activation du paiement sécurisé.",
    filters: "Filtres", sortLatest: "Plus récents", sortPriceLow: "Prix croissant", sortPriceHigh: "Prix décroissant",
    allSizes: "Toutes les tailles", maxPrice: "Prix maximum", immediateStock: "Uniquement en stock immédiat",
    showProducts: "Voir les vêtements", reset: "Réinitialiser", checkout: "Livraison et paiement", delivery: "Livraison",
    total: "Total", paymentUnavailable: "Paiement indisponible pour le moment", paymentPending: "Le paiement sera activé après configuration de la page sécurisée Stripe.",
    noPersonalData: "Aucune commande n’est créée et aucune donnée personnelle n’est demandée sur cet écran.",
    checkoutUnavailable: "Le paiement sécurisé n’est pas encore configuré. Ton panier reste enregistré sur cet appareil.",
    paymentReturnPending: "Ce lien ne permet pas de confirmer une transaction. Le retour depuis Stripe sera activé après connexion du service de confirmation sécurisé.",
    orderReadUnavailable: "Ton rôle ne permet pas de consulter les commandes.", orderManagement: "Gestion des commandes", orderNumber: "Commande", customer: "Client", date: "Date", amount: "Total",
    status: "État", allStatuses: "Tous les états", searchOrders: "Rechercher par numéro, client ou vêtement", deliveries: "Livraisons",
    loadingOrders: "Chargement des commandes…", ordersLoadError: "Impossible de charger les commandes depuis Supabase.",
    noOrders: "Aucune commande n’a encore été enregistrée.", roleReadOnly: "Ton rôle autorise la consultation, mais pas la modification des commandes.",
    orderDetail: "Détail de la commande", address: "Adresse de livraison", phone: "Téléphone", items: "Articles",
    subtotal: "Sous-total", discount: "Remise", updateStatus: "Mettre à jour l’état", updating: "Mise à jour…",
    dashboard: "Tableau de bord", products: "Produits", delivered: "Livrées", lowStock: "Stock faible",
    salesReport: "Ventes confirmées", lastDays: "{days} derniers jours", noSales: "Aucune vente confirmée sur cette période.",
    bestSelling: "Meilleures ventes", inCatalog: "Au catalogue", unitsSold: "Unités vendues", previous: "Précédent", next: "Suivant",
    salesUnavailable: "Les indicateurs de commande ne sont pas accessibles avec ce rôle.", categoryEmpty: "Aucune catégorie active.",
    shippingInfoPending: "Les informations définitives de livraison et de retour seront publiées après configuration des conditions de la boutique.",
    privacyInfo: "Les favoris et le panier sont enregistrés sur cet appareil. Les visites ne sont comptées que si tu acceptes la mesure.",
    acceptAnalytics: "Accepter la mesure", rejectAnalytics: "Refuser", noTracking: "Le suivi des commandes sera activé avec le paiement sécurisé.",
    orderAwaitingPayment: "En attente de paiement", paid: "Payée", review: "En vérification", preparing: "En préparation", packed: "Emballée",
    in_transit: "En livraison", arrived: "Arrivée", delivered_status: "Livrée", cancelled: "Annulée", returned: "Retournée",
    stock: "En stock", atelier: "Sur commande", sku: "Référence", size: "Taille", color: "Couleur", customerName: "Nom du client",
    adminOrderTitle: "Commandes de la boutique", orderStatusNoChange: "Aucune étape suivante n’est disponible pour cette commande.",
    statusUpdateError: "Impossible de modifier la commande. Vérifie ton rôle puis réessaie.", statusUpdated: "État de la commande mis à jour.",
    paidOnlyMetrics: "Seules les commandes dont le paiement est confirmé sont comptabilisées.", adminCatalogSubtitle: "Catalogue relie a Supabase avec acces par role.",
    categories: "Catégories", settings: "Paramètres", refresh: "Actualiser", noResults: "Aucun résultat avec ces filtres.",
    adminBack: "Retour à la boutique", signedOut: "Session fermée", contact: "Contact",
    save: "Enregistrer", newProduct: "Nouveau produit", searchProduct: "Rechercher un produit", editProduct: "Modifier le produit",
    toggleProduct: "Changer la visibilité", deleteProduct: "Supprimer le produit", publishedLabel: "Publié", hiddenLabel: "Masqué",
    noProductsAdmin: "Aucun produit. Ajoute les articles réels dans Supabase pour les publier.",
    archiveQuestion: "Retirer le produit ?", archiveInfo: "Le produit sera archivé dans Supabase. Les lignes de commande existantes seront conservées.",
    confirmArchive: "Confirmer l’archivage", productBusy: "Une commande est en cours. Masque le produit au lieu de le supprimer.",
    newCategory: "Nouvelle catégorie", editCategory: "Modifier", saveCategory: "Enregistrer", invalidCategory: "Le nom est vide ou déjà utilisé.",
    reassignCategory: "Réassigne les produits avant de supprimer cette catégorie.", noProductsInCategory: "Aucune catégorie active pour le moment.",
    deliverySpain: "Livraison · Espagne", shippingFee: "Frais de livraison (€)", freeShippingLimit: "Livraison offerte à partir de (€)",
    externalPaymentsOff: "Les paiements et notifications externes resteront désactivés jusqu’à leur configuration.",
    savedSupabase: "Enregistré dans Supabase.", heroTitle: "Visuels de la boutique", heroSubtitle: "Textes, images et ordre enregistrés dans Supabase",
    addHero: "Ajouter un visuel", publishedHero: "Publié", hiddenHero: "Masqué", noHero: "Aucun visuel de couverture n’est encore publié.",
    editHero: "Modifier le visuel", heroImage: "Image de couverture", linkedProduct: "Produit lié", noLinkedProduct: "Aucun produit lié",
    publishHero: "Publier le visuel", saveSupabase: "Enregistrer dans Supabase", removeHero: "Retirer ce visuel",
    productIdentity: "Identité", productDetails: "Matière, mesures, conformité et SEO", gallery: "Galerie", variantsAvailability: "Variantes et disponibilité",
    nameSpanish: "Nom en espagnol", nameFrench: "Nom en français", priceWithTax: "Prix TTC (€)",
    descSpanish: "Description en espagnol", descFrench: "Description en français", uploadImageError: "Image invalide. Utilise JPG, PNG ou WebP jusqu’à 12 Mo.",
    requiredProductFields: "Ajoute les noms en espagnol et français, le prix, les photos et les variantes.",
    duplicateVariants: "Vérifie les références et supprime les combinaisons en double.", productComplianceFields: "Complète la conformité et configure le stock ou la fabrication à la commande avant publication.",
    composition: "Composition", weightPerArea: "Grammage (g/m²)", care: "Entretien", origin: "Origine", manufacturer: "Fabricant",
    manufacturerAddress: "Adresse du fabricant", manufacturerContact: "Contact électronique", euResponsible: "Responsable UE",
    security: "Sécurité", collection: "Collection", season: "Saison", printTechnique: "Technique d’impression",
    packedWeight: "Poids emballé (g)", dimensions: "Dimensions", photoAlt: "Texte alternatif des photos",
    seoTitle: "Titre SEO", seoDescription: "Description SEO", coverPhoto: "Couverture", removePhoto: "Retirer la photo",
    swatch: "Nuancier", inventory: "Stock", lowThreshold: "Seuil bas",
    productionDays: "Délai de préparation (jours)", workshopQuota: "Capacité de l’atelier", madeToOrder: "Fabriquer en cas de rupture",
    gallerySelect: "Galerie", deleteVariant: "Supprimer la variante", addVariant: "Ajouter une variante", publishedStatus: "Publié",
    shipment: "Exp\u00e9dition", carrier: "Transporteur", serviceName: "Service de livraison", trackingNumber: "Num\u00e9ro de suivi", externalReference: "R\u00e9f\u00e9rence externe",
    shipmentStatus: "\u00c9tat de l'exp\u00e9dition", loadingShipment: "Chargement de l'exp\u00e9dition.", shipmentLoadError: "Impossible de charger l'exp\u00e9dition.", shipmentSaved: "Exp\u00e9dition enregistr\u00e9e.", shipmentSaveError: "Impossible d'enregistrer l'exp\u00e9dition.", saveShipment: "Enregistrer l'exp\u00e9dition",
    loading: "Chargement…", adminNotConfigured: "Supabase n’est pas configuré", adminDenied: "Accès administrateur non autorisé",
    roleDeniedInfo: "Ce compte n’a aucun rôle SIGGIL actif. Contacte la personne propriétaire de la boutique.",
    heroTitleEs: "Titre en espagnol", heroTitleFr: "Titre en français", heroSubtitleEs: "Sous-titre en espagnol", heroSubtitleFr: "Sous-titre en français",
    heroButtonEs: "Bouton en espagnol", heroButtonFr: "Bouton en français", invalidHeroImage: "Image invalide. Utilise JPG, PNG ou WebP jusqu’à 12 Mo.",
    loginBrandHeadline: "La boutique, en coulisses.", loginBrandDescription: "Accès protégé aux collections, commandes et réglages de la boutique.",
    confirmPassword: "Confirmer le mot de passe", createOwner: "Créer le compte propriétaire", alreadyHaveAccount: "J’ai déjà un compte", createFirstOwner: "Créer le premier compte propriétaire",
    ownerSignupNotice: "La demande a été envoyée. Vérifie la boîte de réception de l’adresse propriétaire, confirme le lien puis reconnecte-toi.",
    ownerOnlyEmail: "Le premier compte est réservé à l'adresse propriétaire configurée.", ownerEmailInvalid: "Supabase refuse cette adresse. Vérifie qu'elle est valide et que son domaine possède un DNS public actif.", weakPassword: "Choisis un mot de passe d'au moins 12 caractères et confirme-le.", sessionExpired: "La session a expiré. Reconnecte-toi.", roleDisabled: "Le rôle de ce compte est désactivé.",
    loginFailed: "Connexion impossible.", invalidCode: "Code invalide.",
    passwordOnlyAdmin: "Acces admin protege par mot de passe et role proprietaire.",
        envMissing: "Les variables d’environnement du projet sont absentes.", checkingAccess: "Vérification de la session et des autorisations.",
  },
};

const LocaleContext = createContext<{
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, values?: Record<string, string | number>) => string;
} | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setCurrent] = useState<Locale>(() =>
    localStorage.getItem("siggil.locale") === "fr" ? "fr" : "es",
  );
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = locale === "fr" ? "SIGGIL — Boutique" : "SIGGIL — Tienda";
  }, [locale]);
  const setLocale = (next: Locale) => {
    localStorage.setItem("siggil.locale", next);
    setCurrent(next);
  };
  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: (key: string, values?: Record<string, string | number>) => {
        let text = labels[locale][key] || key;
        for (const [name, value] of Object.entries(values || {}))
          text = text.replaceAll(`{${name}}`, String(value));
        return text;
      },
    }),
    [locale],
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("LocaleProvider is missing.");
  return value;
}

export function LocaleSwitch() {
  const { locale, setLocale, t } = useLocale();
  const flagUrl = (language: "fr" | "es") => `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/siggil-product-media/ui/flags/${language}.png`;
  return (
    <div role="group" aria-label={t("language")} className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-white p-1">
      <button type="button" aria-label="Español" aria-pressed={locale === "es"} onClick={() => setLocale("es")} className={`inline-flex items-center justify-center rounded-full px-2.5 py-1.5 text-sm ${locale === "es" ? "bg-mist" : "opacity-60"}`}>
        <img src={flagUrl("es")} width="20" height="15" alt="" className="h-[15px] w-5 rounded-[2px] object-cover" /> <span className="sr-only">Español</span>
      </button>
      <button type="button" aria-label="Français" aria-pressed={locale === "fr"} onClick={() => setLocale("fr")} className={`inline-flex items-center justify-center rounded-full px-2.5 py-1.5 text-sm ${locale === "fr" ? "bg-mist" : "opacity-60"}`}>
        <img src={flagUrl("fr")} width="20" height="15" alt="" className="h-[15px] w-5 rounded-[2px] object-cover" /> <span className="sr-only">Français</span>
      </button>
    </div>
  );
}
