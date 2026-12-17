/**
 * Bouclier anti-scan du site : les adresses que seuls les robots demandent (/.env, /wp-admin,
 * /phpmyadmin, fichiers .php…) reçoivent une réponse 404 vide, sans rendu de page ni information
 * sur la technologie utilisée. Le blocage des IP insistantes est fait par l'API Django.
 */
const SCAN = /(\/\.(env|git|svn|hg|aws|ssh|docker|vscode|idea|htaccess|htpasswd|ds_store|npmrc)|\.(php\d?|phtml|asp|aspx|jsp|cgi|sql|bak|old|swp|tar|tgz|rar|7z|ini|log|conf|pem|key)$|\/(wp-admin|wp-login|wp-content|wp-includes|wp-json|xmlrpc|wordpress|phpmyadmin|pma|myadmin|adminer|cgi-bin|vendor\/phpunit|actuator|server-status|_ignition|telescope)|\.\.\/|%2e%2e|\/etc\/passwd)/i

export default defineEventHandler((event) => {
  const path = event.path || ''
  if (SCAN.test(path.split('?')[0] || '')) {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    setResponseStatus(event, 404)
    return ''
  }
})
