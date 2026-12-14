export const siteConfig = {
  name: '问途',
  english: 'ASKWAY',
  email: '2825947576@qq.com',
  url: 'https://litlie.zh.kg',
  base: '/',
  software: {
    repositoryUrl: 'https://github.com/LITLIE/AskWay',
    // GitHub Releases 资产直链；换版本时同步 version 与下列 URL
    downloadUrl: 'https://github.com/LITLIE/AskWay/releases/download/v0.5.0/AskWay-0.5.0-Android-release.apk',
    releasesUrl: 'https://github.com/LITLIE/AskWay/releases/tag/v0.5.0',
    publicDownloadAvailable: true,
    platform: 'Android / Windows',
    version: '0.5.0',
    minimumAndroid: '7.0',
    systems: 'Android 7.0 及以上 · Windows 10/11 x64',
    packageLabel: '公开试用版',
    downloads: [
      {
        label: 'Android 真机安装包',
        detail: 'ARM64 / ARMv7 · 45.99 MB · release 签名',
        url: 'https://github.com/LITLIE/AskWay/releases/download/v0.5.0/AskWay-0.5.0-Android-release.apk',
      },
      {
        label: 'Windows 客户端',
        detail: 'x64 NSIS 安装包 · 121.76 MB · 未代码签名',
        url: 'https://github.com/LITLIE/AskWay/releases/download/v0.5.0/AskWay-0.5.0-Windows-x64-Setup.exe',
      },
      {
        label: 'Web 包与服务端便携包',
        detail: '静态站点 zip · Windows x64 免安装后端',
        url: 'https://github.com/LITLIE/AskWay/releases/tag/v0.5.0',
      },
    ],
  },
};
