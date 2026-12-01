# Build APK beta Android trực tiếp trên Windows

Chạy tại `D:\Projects\homespace\hs-mobile-app`. Hướng dẫn này dùng Expo CLI **trên máy** để tạo native project, rồi Gradle để build APK release. Không dùng EAS Build hoặc tài khoản Expo. APK có sẵn JS, assets và cấu hình `.env`; người nhận cài rồi dùng, không cần Metro hay máy build đang mở. Máy build vẫn cần Internet để tải dependency Android khi chưa có cache.

Kết quả cuối cùng:

```text
D:\Projects\homespace\hs-mobile-app\dist\apk\HomeSpace-beta-arm64.apk
```

Bản này dành cho điện thoại Android **ARM64**, Android 7.0 trở lên. Package giữ nguyên `com.homespace.mobile`.

## 1. Chuẩn bị một lần

- Node.js 22 LTS hoặc 24 LTS, Git và **JDK 21**. `JAVA_HOME` phải trỏ tới thư mục JDK, có `bin\java.exe` và `bin\keytool.exe`.
- Android Studio → SDK Manager: cài **Android SDK Platform 36**, **Build-Tools 36.0.0**, **Platform-Tools** và Android SDK Command-line Tools. Chấp nhận SDK licenses; Gradle có thể tải NDK/CMake cần thiết ở lần đầu.
- Đặt `google-services.json` của Firebase Android app `com.homespace.mobile` ở thư mục gốc. Đây là cấu hình client, không phải Firebase service-account key của backend. Project hiện dùng file này cho thông báo đẩy.

```powershell
Set-Location 'D:\Projects\homespace\hs-mobile-app'

# Nếu SDK ở nơi khác, thay bằng Android SDK Location trong Android Studio.
if (-not $env:ANDROID_HOME) {
    $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
}

node --version
java -version
Test-Path "$env:JAVA_HOME\bin\keytool.exe"  # Phải là True.
Test-Path "$env:ANDROID_HOME\build-tools\36.0.0\apksigner.bat"  # True.
npm ci
if ($LASTEXITCODE -ne 0) { throw 'npm ci thất bại; xử lý dependency trước khi build.' }
```

Nếu SDK yêu cầu license, chạy `sdkmanager.bat --licenses` từ Android SDK Command-line Tools rồi đọc/chấp nhận các điều khoản trong terminal. Không cần cài EAS CLI.

## 2. Tạo keystore — chỉ làm một lần

Lưu keystore ngoài repo. Lệnh hỏi mật khẩu trong terminal, không ghi mật khẩu vào command history.

```powershell
$mobileKeyDirectory = Join-Path $env:USERPROFILE '.homespace-signing'
$mobileKeyFile = Join-Path $mobileKeyDirectory 'homespace-beta.jks'
if (Test-Path -LiteralPath $mobileKeyFile) {
    throw 'Keystore đã có. Dùng lại file này, không tạo khóa khác cho các bản cập nhật.'
}
New-Item -ItemType Directory -Path $mobileKeyDirectory -Force | Out-Null
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -storetype JKS `
    -keystore $mobileKeyFile -alias homespace-beta -keyalg RSA -keysize 2048 `
    -validity 10000 -dname 'CN=HomeSpace Beta,OU=Mobile,O=HomeSpace,C=VN'
if ($LASTEXITCODE -ne 0) { throw 'Tạo keystore thất bại.' }
Write-Host "Keystore: $mobileKeyFile"
```

Ghi lại đường dẫn in ra và mật khẩu vừa nhập; bước 3 điền chúng vào `.env`. Nếu đã chọn dùng cùng mật khẩu cho key và keystore thì điền cùng giá trị vào hai biến. Sao lưu keystore và mật khẩu; các bản beta sau phải ký bằng **cùng khóa** để cập nhật đè và giữ dữ liệu ứng dụng.

## 3. Chuẩn bị `.env`

File `.env` nằm **ở gốc repo** (`D:\Projects\homespace\hs-mobile-app\.env`, cạnh `package.json`). File đang có thường chứa địa chỉ dev; sao lưu trước rồi thay bằng giá trị prod bên dưới. URL phải truy cập được từ điện thoại của người dùng.

```powershell
Copy-Item .env .env.dev   # Sao lưu bản dev. Build xong muốn chạy local lại: Copy-Item .env.dev .env -Force
```

```dotenv
# 
EXPO_PUBLIC_GATEWAY_BASE_URL=https://api.your-api.com
EXPO_PUBLIC_KEYCLOAK_BASE_URL=https://auth.your-api.com
EXPO_PUBLIC_KEYCLOAK_REALM=homespace-platform
EXPO_PUBLIC_KEYCLOAK_CLIENT_ID=homespace-id
EXPO_PUBLIC_WEB_BASE_URL=https://your-api.com
EXPO_PUBLIC_REALTIME_ORIGIN=https://mobile.your-api.com
EXPO_PUBLIC_ANDROID_API_HOST=

# Giá trị này chỉ phục vụ ký APK trên máy, KHÔNG đặt tiền tố EXPO_PUBLIC_.
# Đường dẫn và mật khẩu lấy từ bước 2 (tạo keystore); TEN_USER là user Windows của bạn.
# keytool chỉ hỏi một mật khẩu thì điền cùng giá trị cho cả hai dòng mật khẩu.
ANDROID_KEYSTORE_PATH=C:\Users\USERNAME\.homespace-signing\homespace-beta.jks
ANDROID_KEY_ALIAS=homespace-beta
ANDROID_KEYSTORE_PASSWORD=''
ANDROID_KEY_PASSWORD='1240bd169df7fd88a93bae34fb089b202d535cdf3e410c23'
```

`EXPO_PUBLIC_*` được nhúng vào JS lúc build và có thể đọc từ APK. Chỉ dùng chúng cho cấu hình public; không đặt OpenAI key, Gateway internal secret, mật khẩu backend hay private key vào các biến này. Đổi `.env` sau khi build thì phải build và phát APK mới. Script bên dưới nạp đúng `.env`, không lấy `.env.local` hoặc `.env.production` để ghi đè, và vẫn bật cơ chế nhúng public env của Expo.

Với cấu hình hiện tại, Keycloak cần cho phép redirect `homespace://oauth2redirect`. `EXPO_PUBLIC_REALTIME_ORIGIN` cần nằm trong `NOTIFICATION_REALTIME_ORIGINS` của notification-service. `EXPO_PUBLIC_ANDROID_API_HOST` chỉ là tiện ích cho bản dev; APK release dùng URL server đã cấu hình.

## 4. Script build beta

Copy **toàn bộ khối này** vào PowerShell rồi chạy. Script kiểm tra cấu hình, prebuild Android không có `--clean`, build release, căn chỉnh và ký lại APK bằng keystore beta. Project Android hiện mặc định dùng debug signing cho release; vì vậy **chỉ phân phối APK cuối trong `dist\apk`**, không lấy trực tiếp `app-release.apk` của Gradle.

`prebuild` cập nhật project native `android/` do Expo sinh ra và có thể cập nhật scripts/dependency trong `package.json`. Nếu đã tự sửa native, sao lưu những chỉnh sửa đó trước khi chạy; xem lại Git diff sau prebuild. Script không xóa thư mục Android, không tạo lại keystore và không tự cài/gỡ app trên điện thoại.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $mobileProjectDirectory = 'D:\Projects\homespace\hs-mobile-app'
    $mobileSavedEnvironment = @{}
    Push-Location $mobileProjectDirectory
    try {
        foreach ($mobileInput in @('.env', 'google-services.json', 'node_modules\.bin\expo.cmd')) {
            if (-not (Test-Path -LiteralPath $mobileInput -PathType Leaf)) {
                throw "Thiếu $mobileInput. Hoàn tất mục 1–3 trước."
            }
        }

        # Node đọc dotenv theo cú pháp chuẩn, giữ đúng dấu #, = và chuỗi có quote.
        # JSON được giữ trong biến, không in các giá trị môi trường ra terminal.
        $mobileEnvJson = @'
const fs = require("node:fs");
const { parseEnv } = require("node:util");
process.stdout.write(JSON.stringify(parseEnv(fs.readFileSync(".env", "utf8"))));
'@ | & node
        if ($LASTEXITCODE -ne 0) { throw 'Không đọc được .env bằng Node.js.' }
        $mobileDotenv = $mobileEnvJson | ConvertFrom-Json
        $mobileEnvNames = @($mobileDotenv.PSObject.Properties.Name) + @(
            'NODE_ENV', 'EXPO_NO_DOTENV', 'EXPO_NO_CLIENT_ENV_VARS'
        )
        foreach ($mobileEnvName in ($mobileEnvNames | Select-Object -Unique)) {
            $mobileSavedEnvironment[$mobileEnvName] = [Environment]::GetEnvironmentVariable($mobileEnvName, 'Process')
        }
        foreach ($mobileEntry in $mobileDotenv.PSObject.Properties) {
            [Environment]::SetEnvironmentVariable($mobileEntry.Name, [string]$mobileEntry.Value, 'Process')
        }
        $env:NODE_ENV = 'production'
        $env:EXPO_NO_DOTENV = '1'
        # Remove-Item, không dùng SetEnvironmentVariable($null): PowerShell đổi $null thành "" và Expo báo lỗi boolean.
        Remove-Item Env:EXPO_NO_CLIENT_ENV_VARS -ErrorAction SilentlyContinue

        foreach ($mobileRequired in @(
            'EXPO_PUBLIC_GATEWAY_BASE_URL', 'EXPO_PUBLIC_KEYCLOAK_BASE_URL',
            'EXPO_PUBLIC_KEYCLOAK_REALM', 'EXPO_PUBLIC_KEYCLOAK_CLIENT_ID',
            'EXPO_PUBLIC_WEB_BASE_URL', 'EXPO_PUBLIC_REALTIME_ORIGIN',
            'ANDROID_KEYSTORE_PATH', 'ANDROID_KEY_ALIAS',
            'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_PASSWORD'
        )) {
            $mobileConfiguredValue = $mobileDotenv.PSObject.Properties[$mobileRequired]
            if (-not $mobileConfiguredValue -or [string]::IsNullOrWhiteSpace([string]$mobileConfiguredValue.Value)) {
                throw "Thiếu biến $mobileRequired trong .env."
            }
        }
        foreach ($mobileUrlKey in @(
            'EXPO_PUBLIC_GATEWAY_BASE_URL', 'EXPO_PUBLIC_KEYCLOAK_BASE_URL',
            'EXPO_PUBLIC_WEB_BASE_URL', 'EXPO_PUBLIC_REALTIME_ORIGIN'
        )) {
            $mobileUri = $null
            $mobileUrl = [Environment]::GetEnvironmentVariable($mobileUrlKey, 'Process')
            if (-not [Uri]::TryCreate($mobileUrl, [UriKind]::Absolute, [ref]$mobileUri) -or
                $mobileUri.Scheme -ne 'https' -or $mobileUri.IsLoopback -or
                $mobileUri.Host -in @('0.0.0.0', '10.0.2.2', '::') -or $mobileUri.UserInfo) {
                throw "$mobileUrlKey phải là URL HTTPS server, không chứa credentials hoặc địa chỉ localhost/emulator."
            }
        }

        foreach ($mobileSdkVariable in @('JAVA_HOME', 'ANDROID_HOME')) {
            if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($mobileSdkVariable, 'Process'))) {
                throw "Chưa thiết lập $mobileSdkVariable. Xem mục chuẩn bị máy."
            }
        }
        $mobileBuildTools = Join-Path $env:ANDROID_HOME 'build-tools\36.0.0'
        $mobileZipalign = Join-Path $mobileBuildTools 'zipalign.exe'
        $mobileApksigner = Join-Path $mobileBuildTools 'apksigner.bat'
        foreach ($mobileTool in @("$env:JAVA_HOME\bin\java.exe", $mobileZipalign, $mobileApksigner)) {
            if (-not (Test-Path -LiteralPath $mobileTool -PathType Leaf)) {
                throw "Thiếu công cụ $mobileTool. Kiểm tra JAVA_HOME, ANDROID_HOME và Build-Tools 36.0.0."
            }
        }
        $mobileKeystore = (Resolve-Path -LiteralPath $env:ANDROID_KEYSTORE_PATH).Path
        $mobileApp = (Get-Content -Raw -Encoding UTF8 app.json | ConvertFrom-Json).expo
        $mobileFirebase = Get-Content -Raw -Encoding UTF8 google-services.json | ConvertFrom-Json
        $mobileFirebasePackages = @($mobileFirebase.client | ForEach-Object {
            $_.client_info.android_client_info.package_name
        })
        if ($mobileApp.android.package -notin $mobileFirebasePackages) {
            throw 'google-services.json không có Android app khớp package trong app.json.'
        }

        & npm.cmd run typecheck
        if ($LASTEXITCODE -ne 0) { throw 'TypeScript chưa đạt; dừng trước khi build.' }
        & .\node_modules\.bin\expo.cmd prebuild --platform android --no-install
        if ($LASTEXITCODE -ne 0) { throw 'Expo prebuild thất bại.' }
        if (-not (Test-Path -LiteralPath 'android\app\google-services.json')) {
            throw 'Firebase config chưa được chép vào native project.'
        }

        # Ép chạy lại các task để bundle release lấy đúng .env của lần build này.
        & .\android\gradlew.bat -p .\android :app:assembleRelease `
            '-PreactNativeArchitectures=arm64-v8a' --no-daemon --rerun-tasks
        if ($LASTEXITCODE -ne 0) { throw 'Gradle build release thất bại.' }

        $mobileRawApk = Join-Path $mobileProjectDirectory 'android\app\build\outputs\apk\release\app-release.apk'
        if (-not (Test-Path -LiteralPath $mobileRawApk -PathType Leaf)) {
            throw 'Không thấy app-release.apk sau khi Gradle hoàn tất.'
        }
        $mobileAlignedApk = Join-Path $mobileProjectDirectory 'android\app\build\outputs\apk\release\app-release-aligned.apk'
        $mobileOutputDirectory = Join-Path $mobileProjectDirectory 'dist\apk'
        New-Item -ItemType Directory -Path $mobileOutputDirectory -Force | Out-Null
        $mobileFinalApk = Join-Path $mobileOutputDirectory 'HomeSpace-beta-arm64.apk'

        & $mobileZipalign -P 16 -f 4 $mobileRawApk $mobileAlignedApk
        if ($LASTEXITCODE -ne 0) { throw 'Căn chỉnh APK thất bại.' }
        & $mobileApksigner sign --ks $mobileKeystore --ks-key-alias $env:ANDROID_KEY_ALIAS `
            --ks-pass env:ANDROID_KEYSTORE_PASSWORD --key-pass env:ANDROID_KEY_PASSWORD `
            --v4-signing-enabled false --out $mobileFinalApk $mobileAlignedApk
        if ($LASTEXITCODE -ne 0) { throw 'Ký APK thất bại; kiểm tra keystore, alias và mật khẩu.' }
        & $mobileApksigner verify --verbose --print-certs $mobileFinalApk
        if ($LASTEXITCODE -ne 0) { throw 'APK không vượt qua xác minh chữ ký; không phân phối file này.' }
        & $mobileZipalign -c -P 16 4 $mobileFinalApk
        if ($LASTEXITCODE -ne 0) { throw 'APK không vượt qua kiểm tra căn chỉnh; không phân phối file này.' }

        Write-Host "APK beta đã sẵn sàng: $mobileFinalApk"
        Get-FileHash -LiteralPath $mobileFinalApk -Algorithm SHA256
    } finally {
        # Khôi phục môi trường terminal, gồm các password phục vụ ký APK.
        foreach ($mobileEnvName in $mobileSavedEnvironment.Keys) {
            $mobileSavedValue = $mobileSavedEnvironment[$mobileEnvName]
            if ($null -eq $mobileSavedValue) { Remove-Item "Env:$mobileEnvName" -ErrorAction SilentlyContinue }
            else { Set-Item "Env:$mobileEnvName" $mobileSavedValue }
        }
        Pop-Location
    }
}
```

Script không tự đổi version/package trong `app.json` hoặc sửa signing block của Gradle; bước prebuild vẫn cập nhật native project như nêu ở trên. `.env`, keystore và `dist/` đã được `.gitignore` của repo bỏ qua. Mật khẩu ký được truyền bằng tên biến môi trường, không đưa giá trị mật khẩu lên tham số dòng lệnh.

## 5. Cài trên thiết bị

Gửi **`dist\apk\HomeSpace-beta-arm64.apk`** cho người thử beta. Trên điện thoại, mở file và cho phép trình duyệt/trình quản lý file cài ứng dụng từ nguồn đó khi Android hỏi.

Nếu cài bằng USB, bật USB debugging, chấp nhận kết nối rồi chạy tại gốc repo:

```powershell
& "$env:ANDROID_HOME\platform-tools\adb.exe" devices -l
& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r .\dist\apk\HomeSpace-beta-arm64.apk
```

Nếu có nhiều thiết bị, thêm `-s SERIAL_CUA_THIET_BI` trước `install`. Sau khi cài, tắt Metro, rút USB và mở app để xác nhận bản beta chạy độc lập. Kết nối Internet vẫn cần cho API, đăng nhập, chat và thông báo.

Kiểm tra nhanh: đăng nhập/đăng xuất, xem tin và ảnh, chat, mở PDF, quyền camera/mic và thông báo đẩy trên thiết bị thật. Các tính năng native có thể hoạt động khác giữa dev và release, nên cần thử APK cuối trước khi gửi rộng.

## 6. Lỗi thường gặp và bản beta tiếp theo

| Hiện tượng | Cách xử lý |
| --- | --- |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | App đang cài được ký bằng khóa khác, thường là bản dev. Gỡ bản cũ bằng giao diện điện thoại rồi cài beta. **Gỡ app sẽ xóa dữ liệu local**; script không tự làm việc này. |
| `INSTALL_FAILED_NO_MATCHING_ABIS` | Thiết bị/emulator không phải ARM64. APK này dành cho điện thoại ARM64. |
| App hiện màn hình dev launcher hoặc yêu cầu Metro | Kiểm tra đã cài APK cuối trong `dist\apk`, không phải `app-debug.apk`. |
| Không kết nối API hoặc đăng nhập không quay về app | Kiểm tra URL HTTPS trong `.env`, quyền truy cập server và redirect `homespace://oauth2redirect` trong Keycloak, rồi build/cài lại. |
| Không nhận push | Kiểm tra Firebase config đúng package, quyền thông báo và cấu hình FCM backend. App hiện dùng FCM device token trực tiếp, không cần Expo Push Service. |
| SDK/NDK/license lỗi | Cài đúng SDK 36/Build-Tools 36.0.0 và chấp nhận license trong Android SDK Manager hoặc `sdkmanager.bat --licenses`. |

Lần phát hành kế tiếp: giữ nguyên package và keystore, tăng `expo.android.versionCode` trong `app.json` (lần đầu có thể đặt `1`, lần tiếp theo `2`, `3`...), đổi `expo.version` nếu cần, rồi chạy lại script. Thay `.env` cũng cần APK mới. Đây là APK sideload beta; phát hành Google Play/AAB là luồng riêng.

## Tài liệu đối chiếu

- [Expo — build release trực tiếp trên máy](https://docs.expo.dev/guides/local-app-production/).
- [Expo — môi trường `.env` và biến public](https://docs.expo.dev/guides/environment-variables/).
- [Android — apksigner và mật khẩu từ biến môi trường](https://developer.android.com/tools/apksigner).
- [Android — zipalign trước khi ký APK](https://developer.android.com/tools/zipalign).

Hướng dẫn được đối chiếu với Expo SDK 54, React Native 0.81.5 và cấu hình Gradle Android hiện có trong repo. Chưa chạy prebuild, Gradle build, tạo keystore hoặc cài APK trong lần soạn tài liệu này.
