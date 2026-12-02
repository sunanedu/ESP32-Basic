const { withAndroidManifest, withDangerousMod, withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');
module.exports = config => {
  config = withGradleProperties(config, result => {
    result.modResults = result.modResults.filter(item => item.key !== 'android.minSdkVersion');
    result.modResults.push({ type: 'property', key: 'android.minSdkVersion', value: '30' });
    return result;
  });
  config = withAndroidManifest(config, result => {
    const app = result.modResults.manifest.application[0].$;
    app['android:allowBackup'] = 'false';
    app['android:fullBackupContent'] = 'false';
    app['android:dataExtractionRules'] = '@xml/homeguard_backup_rules';
    app['android:usesCleartextTraffic'] = 'false';
    app['android:networkSecurityConfig'] = '@xml/homeguard_network_security';
    return result;
  });
  config = withAppBuildGradle(config, result => {
    if (!result.modResults.contents.includes('META-INF/io.netty.versions.properties'))
      result.modResults.contents += '\nandroid { packagingOptions { resources { excludes += ["META-INF/INDEX.LIST", "META-INF/io.netty.versions.properties"] } } }\n';
    return result;
  });
  return withDangerousMod(config, ['android', async result => {
    const out = path.join(result.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'homeguard_backup_rules.xml'), '<data-extraction-rules><cloud-backup><exclude domain="root" path="."/><exclude domain="file" path="."/><exclude domain="database" path="."/><exclude domain="sharedpref" path="."/></cloud-backup><device-transfer><exclude domain="root" path="."/><exclude domain="file" path="."/><exclude domain="database" path="."/><exclude domain="sharedpref" path="."/></device-transfer></data-extraction-rules>');
    // HTTP is restricted to the ESP SoftAP address; all payloads use Security2.
    fs.writeFileSync(path.join(out, 'homeguard_network_security.xml'), '<network-security-config><base-config cleartextTrafficPermitted="false"/><domain-config cleartextTrafficPermitted="true"><domain includeSubdomains="false">192.168.4.1</domain></domain-config></network-security-config>');
    return result;
  }]);
};
