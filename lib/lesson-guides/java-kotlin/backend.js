import { code as c } from '../code.js';

export default {
  'java-kotlin-interop': {
    why: 'Java 與 Kotlin 編譯成相同的 bytecode，可放在同一個專案互相呼叫，因此能一次轉換一個類別，不必重寫。真正的困難在語言差異的邊界。\n\nKotlin 呼叫 Java 時，沒有標註的型別可能為 null，編譯器不會提醒；在 Java 端加上 JSpecify 的 @NullMarked 與 @Nullable，Kotlin 就能正確判斷。反過來，Java 看不到 Kotlin 的預設參數、頂層函式與 companion 成員的自然寫法，需要以 @JvmOverloads、@file:JvmName、@JvmStatic 產生符合 Java 習慣的形式。Kotlin 沒有受檢例外，若 Java 端需要捕捉，加上 @Throws。Java 無法直接呼叫 suspend 函式，要提供回傳 CompletableFuture 的包裝。Kotlin 的唯讀集合在 Java 端仍可被修改，因此對外要回傳複製品。',
    code: c`// src/main/java/academy/legacy/CourseDirectory.java
package academy.legacy;

import java.util.List;
import java.util.Map;
import org.jspecify.annotations.NullMarked;
import org.jspecify.annotations.Nullable;

@NullMarked
public final class CourseDirectory {
    private static final Map<String, String> TITLES = Map.of("J01", "Java", "K01", "Kotlin");

    public @Nullable String findTitle(String code) {
        return TITLES.get(code);
    }

    public List<String> codes() {
        return TITLES.keySet().stream().sorted().toList();
    }
}
// src/main/kotlin/academy/Prices.kt
@file:JvmName("Prices")

package academy

import java.io.IOException

class PriceList private constructor(private val prices: Map<String, Int>) {
    val codes: List<String> get() = prices.keys.toList()

    @JvmOverloads
    fun priceOf(code: String, discountPercent: Int = 0): Int =
        prices.getValue(code) * (100 - discountPercent) / 100

    companion object {
        const val CURRENCY = "TWD"

        @JvmStatic
        @Throws(IOException::class)
        fun load(source: String): PriceList {
            if (source.isEmpty()) throw IOException("價目表是空的")
            return PriceList(source.split(",").associate { entry ->
                val (code, price) = entry.split("=")
                code to price.toInt()
            })
        }
    }
}

fun formatPrice(amount: Int): String = "§{PriceList.CURRENCY} $amount"
// src/main/kotlin/academy/Report.kt
package academy

import academy.legacy.CourseDirectory

fun describe(directory: CourseDirectory, code: String): String {
    val title: String = directory.findTitle(code) ?: return "$code：沒有這門課"
    return "$code：$title（§{title.length} 個字）"
}
// src/main/java/academy/Main.java
package academy;

import academy.legacy.CourseDirectory;
import java.io.IOException;

public final class Main {
    public static void main(String[] args) throws IOException {
        CourseDirectory directory = new CourseDirectory();
        for (String code : new String[] {"J01", "X99"}) {
            System.out.println(ReportKt.describe(directory, code));
        }

        PriceList prices = PriceList.load("J01=900,K01=1000");
        System.out.println(Prices.formatPrice(prices.priceOf("J01")) + "，折扣後 " + Prices.formatPrice(prices.priceOf("J01", 20)));
        System.out.println(prices.getCodes() + " " + PriceList.CURRENCY);
        try {
            PriceList.load("");
        } catch (IOException error) {
            System.out.println(error.getMessage());
        }
        try {
            ReportKt.describe(null, "J01");
        } catch (NullPointerException error) {
            System.out.println("Kotlin 會在入口檢查非空參數");
        }
    }
}`,
    out: 'J01：Java（4 個字）\nX99：沒有這門課\nTWD 900，折扣後 TWD 720\n[J01, K01] TWD\n價目表是空的\nKotlin 會在入口檢查非空參數',
    walk: ['@NullMarked 表示未標示者都不為 null，因此 findTitle 在 Kotlin 端是 String?。', '@JvmOverloads 產生只有一個參數的多載，讓 Java 也能省略折扣。', 'Prices.kt 指定了 JvmName，所以 Java 寫 Prices.formatPrice；沒有指定的檔案會得到 ReportKt。', 'Kotlin 屬性 codes 在 Java 端成為 getCodes()。', '沒有 @Throws 時，Java 的 catch (IOException) 無法編譯。', 'Gradle 使用 kotlin("jvm") 外掛，就會同時編譯兩種原始碼。'],
    traps: [['一次把整個專案轉成 Kotlin', '難以檢查與回復。從測試或小類別開始，每次轉換後執行測試。'], ['直接保留自動轉換產生的 !!', '只是把問題藏起來。確認該值是否真的可能為 null。']],
    task: ['寫 Kotlin 頂層函式 fun greet(name: String, times: Int = 1): String，讓 Java 也能省略 times，內容為 "Hi name" 重複以空白相連。', c`@JvmOverloads
fun greet(name: String, times: Int = 1): String =
    List(times) { "Hi $name" }.joinToString(" ")`, ['@JvmOverloads', 'times: Int = 1', 'List(times)', 'joinToString(" ")'], '預設參數只有加上標註後，Java 才看得到多載。'],
    quiz: ['Java 方法沒有任何 null 標註，Kotlin 接收回傳值時應如何處理？', ['直接當成非空使用', '確認文件後，明確宣告成 String? 或 String', '一律加 !!', '改用反射'], 1, '平台型別不受編譯器保護，要由開發者決定。'],
    test: { alone: true, cases: ['Java 的 Optional 有值時應轉成 Kotlin 的值。', '空的 Optional 應成為 null；回傳的清單不可影響來源。', 'Java 拋出的受檢例外應轉成領域錯誤，並保留原因。'], code: c`import java.io.IOException
import java.util.Optional
import java.util.concurrent.Callable
import kotlin.jvm.optionals.getOrNull
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertNull

class LegacyAdapterTest {
    class LegacyFailure(cause: Throwable) : RuntimeException("legacy call failed", cause)

    class Adapter(private val find: (String) -> Optional<String>, private val list: Callable<java.util.ArrayList<String>>) {
        fun title(code: String): String? = find(code).getOrNull()

        fun codes(): List<String> = try {
            list.call().toList()
        } catch (error: IOException) {
            throw LegacyFailure(error)
        }
    }

    private val source = arrayListOf("J01")
    private val adapter = Adapter({ code -> Optional.ofNullable(mapOf("J01" to "Java")[code]) }, { source })

    @Test
    fun convertsOptional() {
        assertEquals("Java", adapter.title("J01"))
        assertNull(adapter.title("X"))
    }

    @Test
    fun returnsIndependentList() {
        val codes = adapter.codes()
        source += "K01"
        assertEquals(listOf("J01"), codes)
    }

    @Test
    fun wrapsCheckedException() {
        val broken = Adapter({ Optional.empty() }, { throw IOException("disk") })
        val error = assertFailsWith<LegacyFailure> { broken.codes() }
        assertEquals("disk", assertIs<IOException>(error.cause).message)
    }
}`, debug: '在 IntelliJ 使用 Tools → Kotlin → Show Kotlin Bytecode → Decompile，可看到 Java 端實際的方法名稱與參數。「找不到方法」多半是缺少 @JvmStatic、@JvmOverloads，或忘記檔名後的 Kt。', quiz: ['為什麼要在邊界把 Optional 轉成可空型別？', ['Optional 不能在 Kotlin 使用', '讓內部程式使用一致且受編譯器檢查的表示方式', '節省記憶體', '避免匯入'], 1, '轉換集中在邊界，其他程式就不必認識舊系統。'] }
  },
  'gradle-builds': {
    why: 'Gradle 負責下載套件、編譯、測試與打包。以 Kotlin DSL（build.gradle.kts）撰寫，IDE 能自動完成並檢查型別。專案應提交 Gradle Wrapper（gradlew 與 gradle/wrapper），所有人與 CI 都使用相同版本，執行時一律寫 ./gradlew。\n\n套件版本集中在 gradle/libs.versions.toml（version catalog），避免多個模組版本不一致。implementation 只供內部使用，api 才會暴露給使用者，前者能減少重新編譯。工作（task）應宣告輸入與輸出，沒有改變時就會略過（UP-TO-DATE），也能使用建置快取。以 toolchain 指定 JDK 版本，不依賴開發者電腦的設定。共用設定放在 convention plugin，不要用 allprojects 大量套用。升級前先看 dependencyUpdates 與 release notes，並以 dependencyInsight 追查版本衝突。',
    raw: true,
    code: c`// settings.gradle.kts
rootProject.name = "academy"

dependencyResolutionManagement {
    repositoriesMode = RepositoriesMode.FAIL_ON_PROJECT_REPOS
    repositories { mavenCentral() }
}

include("core", "app")
# gradle/libs.versions.toml
[versions]
junit = "6.1.3"

[libraries]
junit-bom = { module = "org.junit:junit-bom", version.ref = "junit" }
junit-jupiter = { module = "org.junit.jupiter:junit-jupiter" }
junit-launcher = { module = "org.junit.platform:junit-platform-launcher" }
// core/build.gradle.kts
plugins {
    ´java-library´
}

java {
    toolchain { languageVersion = JavaLanguageVersion.of(21) }
}

dependencies {
    testImplementation(platform(libs.junit.bom))
    testImplementation(libs.junit.jupiter)
    testRuntimeOnly(libs.junit.launcher)
}

tasks.test {
    useJUnitPlatform()
}
// core/src/main/java/academy/core/Titles.java
package academy.core;

public final class Titles {
    private Titles() {
    }

    public static String clean(String title) {
        return title.strip();
    }
}
// app/build.gradle.kts
plugins {
    application
}

java {
    toolchain { languageVersion = JavaLanguageVersion.of(21) }
}

dependencies {
    implementation(project(":core"))
}

application {
    mainClass = "academy.app.Main"
}

abstract class CountLines : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val sources: ConfigurableFileCollection

    @get:OutputFile
    abstract val report: RegularFileProperty

    @TaskAction
    fun count() {
        val lines = sources.files.sumOf { it.readLines().size }
        report.get().asFile.writeText("lines=$lines\n")
        logger.lifecycle("lines=$lines")
    }
}

tasks.register<CountLines>("countLines") {
    description = "計算 Java 原始碼行數"
    sources.from(sourceSets.main.get().allJava)
    report = layout.buildDirectory.file("reports/lines.txt")
}
// app/src/main/java/academy/app/Main.java
package academy.app;

import academy.core.Titles;

public final class Main {
    public static void main(String[] args) {
        System.out.println("Course: " + Titles.clean("  Java  "));
    }
}`,
    out: '$ gradle --offline -q :app:run\nCourse: Java\n$ gradle --offline --console=plain :app:countLines | grep -v "^$\\|BUILD\\|Daemon\\|actionable"\n> Task :app:countLines\nlines=9\n$ gradle --offline --console=plain :app:countLines | grep -v "^$\\|BUILD\\|Daemon\\|actionable"\n> Task :app:countLines UP-TO-DATE\n$ gradle --offline -q :app:dependencies --configuration runtimeClasspath | grep project\n\\--- project :core',
    walk: ['settings.gradle.kts 列出模組，並統一設定套件來源；範例以 gradle 執行，實際專案改用 ./gradlew。', 'version catalog 的 junit-jupiter 在程式中寫成 libs.junit.jupiter；BOM 讓相關套件版本一致。', 'app 依賴 core 模組，修改 core 後會自動重新編譯。', 'countLines 宣告了輸入與輸出，因此第二次執行顯示 UP-TO-DATE。', '工作以 register 註冊，只有需要時才會建立。', '加入 Kotlin 只需套用 kotlin("jvm") 外掛並指定版本。'],
    traps: [['套件版本寫 "+" 或 latest.release', '今天能編譯，明天可能失敗。固定版本，並以工具定期更新。'], ['在工作設定區塊中讀取檔案或執行指令', '每次啟動 Gradle 都會執行。移到 @TaskAction 或 doLast。']],
    task: ['寫 dependencies 區塊：公開 libs.jackson.databind，內部使用 project(":core")，測試使用 libs.junit.jupiter。', c`dependencies {
    api(libs.jackson.databind)
    implementation(project(":core"))
    testImplementation(libs.junit.jupiter)
}`, ['api(libs.jackson.databind)', 'implementation(project(":core"))', 'testImplementation(libs.junit.jupiter)'], '只有出現在公開方法型別中的套件才使用 api。'],
    taskNoRun: true,
    quiz: ['工作顯示 UP-TO-DATE 代表什麼？', ['套件已是最新版', '輸入與輸出沒有改變，因此略過執行', '工作失敗', '測試尚未執行'], 1, '必須正確宣告輸入與輸出，Gradle 才能判斷。'],
    test: { alone: true, cases: ['較新的版本應排在較後面。', '位數不同、10 與 9 的比較，以及正式版優先於預覽版。', '格式不正確的版本應拋出例外。'], code: c`import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource
import org.junit.jupiter.params.provider.ValueSource
import kotlin.math.sign
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class VersionTest {
    data class Version(val numbers: List<Int>, val preview: String?) : Comparable<Version> {
        override fun compareTo(other: Version): Int {
            for (index in 0..<maxOf(numbers.size, other.numbers.size)) {
                val difference = numbers.getOrElse(index) { 0 }.compareTo(other.numbers.getOrElse(index) { 0 })
                if (difference != 0) return difference
            }
            return when {
                preview == other.preview -> 0
                preview == null -> 1
                other.preview == null -> -1
                else -> preview.compareTo(other.preview)
            }
        }
    }

    private fun version(text: String): Version {
        val match = requireNotNull(Regex("(\\d+(?:\\.\\d+)*)(?:-([A-Za-z0-9]+))?").matchEntire(text)) { "invalid version: $text" }
        return Version(match.groupValues[1].split(".").map(String::toInt), match.groupValues[2].ifEmpty { null })
    }

    @ParameterizedTest
    @CsvSource("1.9.0, 1.10.0, -1", "2.0, 2.0.0, 0", "2.0.0-RC1, 2.0.0, -1", "2.0.0-RC2, 2.0.0-RC1, 1", "3.0.0-M1, 2.9.9, 1")
    fun comparesVersions(first: String, second: String, expected: Int) {
        assertEquals(expected, version(first).compareTo(version(second)).sign)
    }

    @ParameterizedTest
    @ValueSource(strings = ["", "latest", "1..2", "1.x"])
    fun rejectsInvalidVersion(text: String) {
        assertFailsWith<IllegalArgumentException> { version(text) }
    }
}`, debug: '建置失敗時加上 --stacktrace；套件版本不如預期時執行 ./gradlew dependencyInsight --dependency 名稱，查看是誰要求該版本。速度變慢則用 --scan 或 --profile 分析。', quiz: ['為什麼要測試 1.9.0 與 1.10.0？', ['版本很常見', '以文字比較會誤判 1.9.0 較新', '測試預覽版', '檢查格式'], 1, '版本必須逐段以數字比較。'] }
  },
  'junit-kotest-mocks': {
    why: '自動測試讓修改更安心，但測試本身也要值得信任：測試應驗證可觀察的行為，而不是內部怎麼寫，否則重構時就會大量失敗。每個測試獨立準備資料，失敗訊息要能看出原因。多數測試應是快速的單元測試，再以少量整合測試確認資料庫、JSON 與框架設定。\n\nJUnit 是 Java 的標準；Kotlin 可沿用 JUnit 搭配 kotlin.test，也可使用 Kotest 的斷言與多種撰寫風格。MockK 專為 Kotlin 設計，能處理 final 類別與 suspend 函式；Java 常用 Mockito。Mock 適合模擬付款、寄信這類外部邊界，並確認呼叫內容；資料儲存用手寫的記憶體版本（fake）通常更清楚。不要 mock 資料類別，也不要 mock 正在測試的物件。時間與亂數由外部傳入，測試結果才會固定。',
    code: c`// src/main/kotlin/academy/Enrollment.kt
package academy

import java.time.Clock
import java.time.Instant

data class Enrollment(val student: String, val courseId: Int, val at: Instant)

interface EnrollmentStore {
    fun count(courseId: Int): Int
    fun add(enrollment: Enrollment): Boolean
}

interface Mailer {
    fun send(to: String, subject: String)
}

class EnrollmentService(private val store: EnrollmentStore, private val mailer: Mailer, private val clock: Clock) {
    fun enroll(student: String, courseId: Int, capacity: Int): Enrollment {
        check(store.count(courseId) < capacity) { "課程已額滿" }
        val enrollment = Enrollment(student, courseId, clock.instant())
        check(store.add(enrollment)) { "已經報名" }
        mailer.send(student, "課程 $courseId 報名成功")
        return enrollment
    }
}
// src/test/kotlin/academy/EnrollmentServiceTest.kt
package academy

import io.kotest.assertions.assertSoftly
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset
import org.junit.jupiter.api.Nested
import org.junit.jupiter.api.Test

class InMemoryStore : EnrollmentStore {
    private val items = linkedMapOf<Pair<String, Int>, Enrollment>()

    override fun count(courseId: Int) = items.keys.count { it.second == courseId }

    override fun add(enrollment: Enrollment) =
        items.putIfAbsent(enrollment.student to enrollment.courseId, enrollment) == null
}

class EnrollmentServiceTest {
    private val now = Instant.parse("2026-09-01T00:00:00Z")
    private val mailer = mockk<Mailer>(relaxUnitFun = true)
    private val service = EnrollmentService(InMemoryStore(), mailer, Clock.fixed(now, ZoneOffset.UTC))

    @Test
    fun savesEnrollmentAndSendsMail() {
        val subject = slot<String>()
        every { mailer.send("ada@example.com", capture(subject)) } returns Unit

        val enrollment = service.enroll("ada@example.com", 1, capacity = 2)

        assertSoftly {
            enrollment.at shouldBe now
            subject.captured shouldContain "課程 1"
        }
    }

    @Nested
    inner class WhenRejected {
        @Test
        fun fullCourseSendsNoMail() {
            service.enroll("ada@example.com", 1, capacity = 1)
            shouldThrow<IllegalStateException> { service.enroll("bo@example.com", 1, capacity = 1) }
                .message shouldBe "課程已額滿"
            verify(exactly = 0) { mailer.send("bo@example.com", any()) }
        }

        @Test
        fun repeatedEnrollmentSendsMailOnce() {
            service.enroll("ada@example.com", 1, capacity = 5)
            shouldThrow<IllegalStateException> { service.enroll("ada@example.com", 1, capacity = 5) }
            verify(exactly = 1) { mailer.send(any(), any()) }
        }
    }
}`,
    out: '$ java -XX:+EnableDynamicAgentLoading -Dstdout.encoding=UTF-8 org.junit.platform.console.ConsoleLauncher execute --scan-classpath=out --include-engine=junit-jupiter --details=tree --details-theme=ascii --disable-banner --disable-ansi-colors 2>/dev/null | grep "\\[OK\\]\\|tests failed"\n\'-- JUnit Jupiter [OK]\n  \'-- EnrollmentServiceTest [OK]\n    +-- savesEnrollmentAndSendsMail() [OK]\n    \'-- WhenRejected [OK]\n      +-- fullCourseSendsNoMail() [OK]\n      \'-- repeatedEnrollmentSendsMailOnce() [OK]\n[         0 tests failed          ]',
    walk: ['平常執行 ./gradlew test；這裡直接呼叫 JUnit 的命令列工具以顯示結果。', 'InMemoryStore 是 fake，行為與真正的儲存一致，讀起來比多個 every 更清楚。', '固定的 Clock 讓時間可以精確比較。', 'slot 取得實際傳入的內容，verify 檢查呼叫次數。', 'assertSoftly 會一次列出所有不符，而不是停在第一個。', 'JUnit 為每個測試建立新的類別實例，因此欄位不會共用。'],
    traps: [['verify 每一個內部呼叫', '重構就失敗。只驗證對外可見的結果與副作用。'], ['測試共用 companion object 中的可變資料', '單獨執行成功、一起執行卻失敗。每個測試建立自己的資料。']],
    task: ['以 MockK 寫兩行：建立 Rates 的 mock 變數 rates；設定 rates.of("USD") 回傳 32.0。', c`val rates = mockk<Rates>()
every { rates.of("USD") } returns 32.0`, ['mockk<Rates>()', 'every { rates.of("USD") }', 'returns 32.0'], 'every 描述呼叫，returns 指定結果。'],
    taskNoRun: true,
    quiz: ['哪一種相依物件最適合使用 mock 驗證？', ['data class', '寄信或付款等外部服務', 'String', '正在測試的類別'], 1, '外部副作用需要確認有沒有呼叫，以及呼叫的內容。'],
    test: { alone: true, cases: ['成功付款應記錄一次，並使用正確金額。', '金額為 0 時不需要呼叫付款服務。', '付款失敗時不可記錄，且應傳出原始錯誤。'], code: c`import io.mockk.confirmVerified
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import io.mockk.verifyOrder
import kotlin.test.Test
import kotlin.test.assertFailsWith
import kotlin.test.assertSame

class BillingTest {
    interface Gateway {
        fun charge(user: String, cents: Long): String
    }

    interface Ledger {
        fun record(paymentId: String, cents: Long)
    }

    class Billing(private val gateway: Gateway, private val ledger: Ledger) {
        fun bill(user: String, cents: Long) {
            require(cents >= 0) { "amount must not be negative" }
            if (cents == 0L) return
            ledger.record(gateway.charge(user, cents), cents)
        }
    }

    private val gateway = mockk<Gateway>()
    private val ledger = mockk<Ledger>(relaxUnitFun = true)
    private val billing = Billing(gateway, ledger)

    @Test
    fun recordsSuccessfulPayment() {
        every { gateway.charge("ada", 900) } returns "P1"
        billing.bill("ada", 900)
        verifyOrder {
            gateway.charge("ada", 900)
            ledger.record("P1", 900)
        }
        confirmVerified(gateway, ledger)
    }

    @Test
    fun freeItemNeedsNoPayment() {
        billing.bill("ada", 0)
        verify(exactly = 0) { gateway.charge(any(), any()) }
        confirmVerified(gateway, ledger)
    }

    @Test
    fun failedPaymentIsNotRecorded() {
        val declined = IllegalStateException("declined")
        every { gateway.charge(any(), any()) } throws declined
        assertSame(declined, assertFailsWith<IllegalStateException> { billing.bill("ada", 900) })
        verify(exactly = 0) { ledger.record(any(), any()) }
    }
}`, debug: '「no answer found」代表 mock 收到沒有設定的呼叫，訊息會列出實際參數。測試時好時壞，尋找真實時間、亂數、共用狀態或 Thread.sleep。', quiz: ['confirmVerified 有什麼作用？', ['重新執行測試', '確認沒有其他未預期的呼叫', '建立 mock', '清除資料'], 1, '例如多扣一次款，就會被發現。'] }
  },
  'spring-rest': {
    why: 'Spring Boot 依 classpath 上的套件自動完成設定，讓你專注於業務。它的核心是依賴注入：標註 @Service、@RestController 的類別由容器建立，並把需要的物件由建構子傳入，因此類別不必自行建立相依物件，也容易測試。\n\nController 只負責 HTTP：解析路徑與參數、呼叫 Service、決定狀態碼。規則放在 Service，資料存取放在 Repository。REST 慣例是以名詞表示資源，GET 查詢、POST 建立（回傳 201 與 Location）、PUT 取代、PATCH 部分修改、DELETE 刪除（204）。列表必須限制筆數。錯誤使用標準的 application/problem+json 格式，用戶端才能一致處理。Spring Boot 4 使用 spring-boot-starter-webmvc。容器中的物件預設為單例並由多個請求共用，因此不可在欄位存放單次請求的資料。',
    code: c`// src/main/java/academy/Application.java
package academy;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class Application {
    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}
// src/main/java/academy/Course.java
package academy;

public record Course(long id, String title, int hours) {
}
// src/main/java/academy/CourseRequest.java
package academy;

public record CourseRequest(String title, int hours) {
}
// src/main/java/academy/CourseService.java
package academy;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentSkipListMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Service;

@Service
public class CourseService {
    private final ConcurrentSkipListMap<Long, Course> courses = new ConcurrentSkipListMap<>(Map.of(
        1L, new Course(1, "Java", 40), 2L, new Course(2, "Kotlin", 30)));
    private final AtomicLong nextId = new AtomicLong(3);

    public List<Course> list(String keyword, long after, int limit) {
        return courses.tailMap(after, false).values().stream()
            .filter(course -> course.title().toLowerCase(java.util.Locale.ROOT).contains(keyword.toLowerCase(java.util.Locale.ROOT)))
            .limit(limit).toList();
    }

    public Optional<Course> find(long id) {
        return Optional.ofNullable(courses.get(id));
    }

    public Course create(CourseRequest request) {
        Course course = new Course(nextId.getAndIncrement(), request.title(), request.hours());
        courses.put(course.id(), course);
        return course;
    }

    public Optional<Course> replace(long id, CourseRequest request) {
        return Optional.ofNullable(courses.computeIfPresent(id, (key, old) -> new Course(id, request.title(), request.hours())));
    }

    public void delete(long id) {
        courses.remove(id);
    }
}
// src/main/java/academy/CourseController.java
package academy;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

@RestController
@RequestMapping("/api/courses")
public class CourseController {
    private final CourseService service;

    public CourseController(CourseService service) {
        this.service = service;
    }

    @GetMapping
    public List<Course> list(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "0") long after,
                             @RequestParam(defaultValue = "20") int limit) {
        return service.list(q, after, Math.clamp(limit, 1, 100));
    }

    @GetMapping("/{id}")
    public Course show(@PathVariable long id) {
        return service.find(id).orElseThrow(() -> notFound(id));
    }

    @PostMapping
    public ResponseEntity<Course> create(@RequestBody CourseRequest request, UriComponentsBuilder uri) {
        Course course = service.create(request);
        return ResponseEntity.created(uri.path("/api/courses/{id}").build(course.id())).body(course);
    }

    @PutMapping("/{id}")
    public Course replace(@PathVariable long id, @RequestBody CourseRequest request) {
        return service.replace(id, request).orElseThrow(() -> notFound(id));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long id) {
        service.delete(id);
    }

    private static ResponseStatusException notFound(long id) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "找不到課程 " + id);
    }
}
# src/main/resources/application.properties
spring.mvc.problemdetails.enabled=true`,
    out: 'GET /api/courses?limit=1 → 200 [{"id":1,"title":"Java","hours":40}]\nGET /api/courses?after=1&q=KOT → 200 [{"id":2,"title":"Kotlin","hours":30}]\nPOST /api/courses {"title":"Go","hours":20} → 201 Location: /api/courses/3 {"id":3,"title":"Go","hours":20}\nPUT /api/courses/3 {"title":"Go 進階","hours":25} → 200 {"id":3,"title":"Go 進階","hours":25}\nGET /api/courses/9 → 404 {"detail":"找不到課程 9","status":404,"title":"Not Found"}\nGET /api/courses/abc → 400 {"detail":"Failed to convert \'id\' with value: \'abc\'","status":400,"title":"Bad Request"}\nDELETE /api/courses/3 → 204\nGET /api/courses/3 → 404 {"detail":"找不到課程 3","status":404,"title":"Not Found"}',
    walk: ['@SpringBootApplication 所在的 package 與其下層會自動掃描元件。', '只有一個建構子時，不需要 @Autowired。', 'Math.clamp 限制每頁筆數，避免一次取出全部資料。', 'after 以最後一筆的編號繼續，比頁碼更穩定。', 'POST 回傳 201 與新資源的 Location。', '非數字的編號自動回傳 400；DELETE 重複執行結果相同，因此一律 204。'],
    traps: [['在 Controller 欄位存放目前使用者', '多個請求共用同一物件，資料會互相混淆。以參數傳遞。'], ['以 @Autowired 注入 private 欄位', '難以測試，也看不出必要相依。改用建構子。']],
    task: ['寫 @GetMapping("/{id}/title") 方法 public Map<String, String> title(@PathVariable long id)：呼叫 show(id)，回傳只含 title 的 Map。', c`@GetMapping("/{id}/title")
public Map<String, String> title(@PathVariable long id) {
    return Map.of("title", show(id).title());
}`, ['@GetMapping("/{id}/title")', '@PathVariable long id', 'Map.of("title", show(id).title())'], '回傳的 Map 會自動轉成 JSON。'],
    taskPre: 'import org.springframework.web.bind.annotation.*;\nrecord Course(long id, String title) {}', taskIn: 'Course show(long id) { return new Course(id, "Java"); }',
    quiz: ['成功建立資源時，應回傳什麼？', ['200 與空內容', '201 與指向新資源的 Location', '204', '302'], 1, '用戶端可由 Location 得知新資源的位置。'],
    test: { cases: ['查詢存在的課程應回傳正確 JSON。', '每頁筆數超過上限時應限制為 100。', '不存在的課程應回傳 404 問題格式。'], code: c`package academy;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(CourseController.class)
class CourseControllerTest {
    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private CourseService service;

    @Test
    void returnsCourse() throws Exception {
        when(service.find(1)).thenReturn(Optional.of(new Course(1, "Java", 40)));
        mvc.perform(get("/api/courses/1"))
            .andExpect(status().isOk())
            .andExpect(content().json("{\"id\":1,\"title\":\"Java\",\"hours\":40}"));
    }

    @Test
    void missingCourseIsProblem() throws Exception {
        when(service.find(9)).thenReturn(Optional.empty());
        mvc.perform(get("/api/courses/9"))
            .andExpect(status().isNotFound())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.detail").value("找不到課程 9"));
    }

    @Test
    void limitsPageSize() throws Exception {
        mvc.perform(get("/api/courses").param("limit", "9999")).andExpect(status().isOk());
        verify(service).list("", 0, 100);
    }

    @Test
    void createReturnsLocation() throws Exception {
        when(service.create(any())).thenReturn(new Course(7, "Go", 20));
        mvc.perform(post("/api/courses").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Go\",\"hours\":20}"))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", "http://localhost/api/courses/7"));
    }
}`, debug: '啟動失敗時，由下往上看第一個 Caused by；「required a bean」表示類別沒有標註，或不在掃描的 package 中。路由找不到則以 logging.level.web=DEBUG 查看對應結果。', quiz: ['@WebMvcTest 與啟動整個應用程式的差別是什麼？', ['會連真正的資料庫', '只載入 Web 相關元件，因此較快，Service 以替身提供', '不執行 Controller', '只能測試 GET'], 1, '另外仍需要少量 @SpringBootTest 確認整體設定。'] }
  },
  'validation-errors': {
    why: '驗證分成兩層：格式問題（必填、長度、範圍）在進入 Controller 時以 Bean Validation 檢查；業務規則（名額已滿、代碼重複）由 Service 判斷。前者只需在請求類別標註並加上 @Valid，後者以領域例外表示。\n\n所有錯誤由 @RestControllerAdvice 集中轉換，Controller 就不必到處寫 try。狀態碼要讓用戶端知道該怎麼做：400 或 422 表示內容要修正、404 找不到、409 與目前狀態衝突、500 是伺服器問題。欄位錯誤應一次全部回傳。未預期的例外只回傳通用訊息，完整內容寫入伺服器紀錄，不可把 SQL 或堆疊內容傳給使用者。Kotlin 的標註要寫 @field:NotBlank，確保作用在欄位上；非空型別缺少時，Jackson 會先拒絕，因此也要處理解析錯誤。資料庫唯一鍵是最後防線。',
    code: c`// src/main/kotlin/academy/Application.kt
package academy

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication

@SpringBootApplication
class Application

fun main(args: Array<String>) {
    runApplication<Application>(*args)
}
// src/main/kotlin/academy/Courses.kt
package academy

import jakarta.validation.Valid
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Pattern
import jakarta.validation.constraints.Size
import java.util.concurrent.ConcurrentHashMap
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

data class CreateCourse(
    @field:Pattern(regexp = "[A-Z]\\d{2}", message = "格式須為一個大寫字母加兩位數字")
    val code: String,
    @field:NotBlank(message = "不可空白")
    @field:Size(max = 20, message = "最多 {max} 個字")
    val title: String,
    @field:Min(1, message = "至少 {value} 小時")
    @field:Max(200, message = "最多 {value} 小時")
    val hours: Int,
)

data class CourseResponse(val code: String, val title: String, val hours: Int)

sealed class CourseException(message: String) : RuntimeException(message)
class CourseNotFound(code: String) : CourseException("找不到課程 $code")
class DuplicateCourse(code: String) : CourseException("課程代碼 $code 已存在")

@Service
class CourseService {
    private val courses = ConcurrentHashMap<String, CourseResponse>()

    fun create(input: CreateCourse): CourseResponse {
        val course = CourseResponse(input.code, input.title.trim(), input.hours)
        if (courses.putIfAbsent(course.code, course) != null) throw DuplicateCourse(course.code)
        return course
    }

    fun get(code: String): CourseResponse {
        check(code != "BUG") { "jdbc:postgresql://db.internal 連線失敗" }
        return courses[code] ?: throw CourseNotFound(code)
    }
}

@RestController
@RequestMapping("/api/courses")
class CourseController(private val service: CourseService) {
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    fun create(@Valid @RequestBody input: CreateCourse) = service.create(input)

    @GetMapping("/{code}")
    fun get(@PathVariable code: String) = service.get(code)
}
// src/main/kotlin/academy/ApiErrors.kt
package academy

import org.slf4j.LoggerFactory
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.HttpStatusCode
import org.springframework.http.ProblemDetail
import org.springframework.http.ResponseEntity
import org.springframework.http.converter.HttpMessageNotReadableException
import org.springframework.web.bind.MethodArgumentNotValidException
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.context.request.WebRequest
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler

@RestControllerAdvice
class ApiErrors : ResponseEntityExceptionHandler() {
    private val log = LoggerFactory.getLogger(javaClass)

    @ExceptionHandler
    fun domain(error: CourseException): ProblemDetail = when (error) {
        is CourseNotFound -> problem(HttpStatus.NOT_FOUND, error.message)
        is DuplicateCourse -> problem(HttpStatus.CONFLICT, error.message)
    }

    @ExceptionHandler
    fun unexpected(error: Exception): ProblemDetail {
        log.error("未預期的錯誤", error)
        return problem(HttpStatus.INTERNAL_SERVER_ERROR, "系統發生錯誤，請稍後再試")
    }

    override fun handleMethodArgumentNotValid(
        ex: MethodArgumentNotValidException, headers: HttpHeaders, status: HttpStatusCode, request: WebRequest,
    ): ResponseEntity<Any>? {
        val body = problem(HttpStatus.UNPROCESSABLE_CONTENT, "欄位內容不正確")
        body.setProperty("errors", ex.fieldErrors.groupBy({ it.field }, { it.defaultMessage.orEmpty() }).toSortedMap())
        return ResponseEntity.unprocessableContent().body(body)
    }

    override fun handleHttpMessageNotReadable(
        ex: HttpMessageNotReadableException, headers: HttpHeaders, status: HttpStatusCode, request: WebRequest,
    ): ResponseEntity<Any>? =
        ResponseEntity.badRequest().body(problem(HttpStatus.BAD_REQUEST, "JSON 格式錯誤或缺少必填欄位"))

    private fun problem(status: HttpStatus, detail: String?) = ProblemDetail.forStatusAndDetail(status, detail)
}`,
    out: 'POST /api/courses {"code":"J01","title":" Java ","hours":40} → 201 {"code":"J01","title":"Java","hours":40}\nPOST /api/courses {"code":"J01","title":"Java 2","hours":40} → 409 {"detail":"課程代碼 J01 已存在","status":409,"title":"Conflict"}\nPOST /api/courses {"code":"j1","title":" ","hours":0} → 422 {"detail":"欄位內容不正確","status":422,"title":"Unprocessable Content","errors":{"code":["格式須為一個大寫字母加兩位數字"],"hours":["至少 1 小時"],"title":["不可空白"]}}\nPOST /api/courses {"code":"K01","hours":30} → 400 {"detail":"JSON 格式錯誤或缺少必填欄位","status":400,"title":"Bad Request"}\nPOST /api/courses {"code": → 400 {"detail":"JSON 格式錯誤或缺少必填欄位","status":400,"title":"Bad Request"}\nGET /api/courses/X99 → 404 {"detail":"找不到課程 X99","status":404,"title":"Not Found"}\nGET /api/courses/BUG → 500 {"detail":"系統發生錯誤，請稍後再試","status":500,"title":"Internal Server Error"}\nPUT /api/courses/J01 {} → 405 {"detail":"Method \'PUT\' is not supported.","status":405,"title":"Method Not Allowed"}',
    walk: ['@Valid 觸發檢查，失敗時方法不會執行。', '三個欄位的錯誤一次回傳，使用者不必反覆送出。', '缺少 title 時，Kotlin 的非空型別使解析失敗，回傳 400。', 'CourseException 是 sealed，新增錯誤種類時，when 會提醒補上狀態碼。', 'BUG 模擬內部錯誤：回應不含資料庫位址，完整內容只寫入紀錄。', '繼承 ResponseEntityExceptionHandler 後，405 等框架錯誤也使用相同格式。'],
    traps: [['Kotlin 寫 @NotBlank val title', '可能標註在建構子參數而沒有作用。明確寫成 @field:NotBlank。'], ['回傳 error.message 給所有例外', '會洩漏內部資訊。只有預期的領域錯誤才顯示訊息。']],
    task: ['寫 data class RenameCourse：title 為 String，不可空白且最多 20 個字，使用 @field 標註。', c`data class RenameCourse(
    @field:NotBlank
    @field:Size(max = 20)
    val title: String,
)`, ['data class RenameCourse(', '@field:NotBlank', '@field:Size(max = 20)', 'val title: String'], '兩個標註都放在同一個屬性前。'],
    taskPre: 'import jakarta.validation.constraints.*',
    quiz: ['課程代碼已被使用，最適合回傳哪個狀態碼？', ['400', '409', '500', '200'], 1, '請求格式正確，但與目前資料衝突。'],
    test: { cases: ['合法資料應建立成功。', '長度與數值的上下限應正確判斷。', '所有欄位錯誤應一次列出；重複代碼回傳 409；內部錯誤不可洩漏。'], code: c`package academy

import org.hamcrest.Matchers.containsString
import org.hamcrest.Matchers.not
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest
import org.springframework.context.annotation.Import
import org.springframework.http.MediaType
import org.springframework.test.annotation.DirtiesContext
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post

@WebMvcTest(CourseController::class)
@Import(CourseService::class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class CourseErrorsTest(@Autowired private val mvc: MockMvc) {
    private fun create(code: String, title: String, hours: Int) = mvc.post("/api/courses") {
        contentType = MediaType.APPLICATION_JSON
        content = """{"code":"$code","title":"$title","hours":$hours}"""
    }

    @ParameterizedTest
    @CsvSource("1, 1, 201", "20, 200, 201", "21, 1, 422", "1, 0, 422", "1, 201, 422")
    fun checksLimits(length: Int, hours: Int, status: Int) {
        create("J01", "a".repeat(length), hours).andExpect { status { isEqualTo(status) } }
    }

    @Test
    fun reportsEveryField() {
        create("bad", "", 0).andExpect {
            status { isUnprocessableContent() }
            content { contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON) }
            jsonPath("$.errors.code[0]") { exists() }
            jsonPath("$.errors.title[0]") { value("不可空白") }
            jsonPath("$.errors.hours[0]") { value("至少 1 小時") }
        }
    }

    @Test
    fun duplicateIsConflict() {
        create("J01", "Java", 40).andExpect { status { isCreated() } }
        create("J01", "Other", 40).andExpect { status { isConflict() } }
        mvc.get("/api/courses/J01").andExpect { jsonPath("$.title") { value("Java") } }
    }

    @Test
    fun internalDetailsStayPrivate() {
        mvc.get("/api/courses/BUG").andExpect {
            status { isInternalServerError() }
            content { string(not(containsString("jdbc"))) }
        }
    }
}`, debug: '驗證沒有作用時，依序檢查 @Valid、@field:、以及是否加入 spring-boot-starter-validation。回傳預設錯誤頁，表示例外沒有被 @RestControllerAdvice 接住，或類別不在掃描範圍。', quiz: ['為什麼要驗證 500 回應不含 jdbc？', ['縮短內容', '避免把內部主機與結構洩漏給外部', '測試資料庫', '檢查 JSON'], 1, '錯誤處理日後被修改時，測試能防止再次洩漏。'] }
  },
  'spring-data': {
    why: 'Spring Data JPA 由介面自動產生常用查詢，Hibernate 負責把物件對應到資料表。它節省大量程式，但必須知道背後執行了哪些 SQL。最常見的問題是 N+1：查詢 100 門課程後，逐一讀取老師又多出 100 次查詢；以 JOIN FETCH、@EntityGraph 或直接查詢 DTO 解決。關聯一律設為 LAZY。\n\n@Transactional 放在 Service：方法內全部成功才提交，拋出非受檢例外則還原。交易中取得的 Entity 受到追蹤，修改欄位後不必呼叫 save，提交時會自動更新。要注意同類別內部呼叫不會經過代理，因此 @Transactional 無效。多人同時編輯用 @Version 偵測衝突。資料表結構以 Flyway 等遷移工具管理，正式環境設定 ddl-auto=validate，並關閉 open-in-view，避免在產生 JSON 時才意外查詢。',
    code: c`// src/main/java/academy/Teacher.java
package academy;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "teachers")
public class Teacher {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String name;

    protected Teacher() {
    }

    public Teacher(String name) {
        this.name = name;
    }

    public String getName() {
        return name;
    }
}
// src/main/java/academy/Course.java
package academy;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "courses")
public class Course {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String title;
    private int seats;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "teacher_id")
    private Teacher teacher;
    @Version
    private int version;

    protected Course() {
    }

    public Course(String title, int seats, Teacher teacher) {
        this.title = title;
        this.seats = seats;
        this.teacher = teacher;
    }

    public void rename(String title) {
        if (title.isBlank()) {
            throw new IllegalArgumentException("標題不可空白");
        }
        this.title = title;
    }

    public Long getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public int getSeats() {
        return seats;
    }

    public Teacher getTeacher() {
        return teacher;
    }
}
// src/main/java/academy/CourseRepository.java
package academy;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface CourseRepository extends JpaRepository<Course, Long> {
    record Summary(String title, String teacher) {
    }

    List<Course> findBySeatsGreaterThanOrderByTitle(int seats);

    @Query("select c from Course c join fetch c.teacher order by c.title")
    List<Course> findAllWithTeacher();

    @Query("select new academy.CourseRepository$Summary(c.title, t.name) from Course c join c.teacher t order by c.title")
    List<Summary> summaries();

    @Modifying(clearAutomatically = true)
    @Query("update Course c set c.seats = c.seats - 1 where c.id = :id and c.seats > 0")
    int reserve(long id);
}
// src/main/java/academy/CourseService.java
package academy;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CourseService {
    private final CourseRepository courses;

    public CourseService(CourseRepository courses) {
        this.courses = courses;
    }

    @Transactional(readOnly = true)
    public List<String> namesOneByOne() {
        return courses.findAll().stream().map(course -> course.getTeacher().getName()).toList();
    }

    @Transactional(readOnly = true)
    public List<String> namesTogether() {
        return courses.findAllWithTeacher().stream().map(course -> course.getTeacher().getName()).toList();
    }

    @Transactional
    public void rename(long id, String title) {
        courses.findById(id).orElseThrow().rename(title);
    }

    @Transactional
    public void reserveAll(List<Long> ids) {
        for (long id : ids) {
            if (courses.reserve(id) != 1) {
                throw new IllegalStateException("課程 " + id + " 沒有名額");
            }
        }
    }
}
// src/main/java/academy/Application.java
package academy;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class Application {
    public static void main(String[] args) {
        SpringApplication.run(Application.class, args).close();
    }
}
// src/main/java/academy/Demo.java
package academy;

import jakarta.persistence.EntityManagerFactory;
import java.util.List;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class Demo implements CommandLineRunner {
    private final CourseService service;
    private final CourseRepository courses;
    private final Statistics statistics;

    public Demo(CourseService service, CourseRepository courses, EntityManagerFactory factory) {
        this.service = service;
        this.courses = courses;
        this.statistics = factory.unwrap(SessionFactory.class).getStatistics();
    }

    @Override
    public void run(String... args) {
        System.out.println("逐一讀取 " + countQueries(service::namesOneByOne) + " 次，一次讀取 " + countQueries(service::namesTogether) + " 次");
        System.out.println(courses.summaries());

        service.rename(1, "Java 進階");
        System.out.println(courses.findBySeatsGreaterThanOrderByTitle(0).stream().map(Course::getTitle).toList());
        try {
            service.reserveAll(List.of(1L, 3L));
        } catch (IllegalStateException error) {
            System.out.println(error.getMessage() + "，課程 1 名額仍為 " + courses.findById(1L).orElseThrow().getSeats());
        }
    }

    private long countQueries(Runnable work) {
        statistics.clear();
        work.run();
        return statistics.getPrepareStatementCount();
    }
}
# src/main/resources/application.properties
spring.main.web-application-type=none
spring.main.banner-mode=off
logging.level.root=error
spring.datasource.url=jdbc:h2:mem:academy
spring.sql.init.mode=always
spring.jpa.hibernate.ddl-auto=validate
spring.jpa.open-in-view=false
spring.jpa.properties.hibernate.generate_statistics=true
-- src/main/resources/schema.sql
CREATE TABLE teachers (id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, name VARCHAR(255) NOT NULL);
CREATE TABLE courses (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  seats INT NOT NULL CHECK (seats >= 0),
  teacher_id BIGINT NOT NULL REFERENCES teachers (id),
  version INT NOT NULL DEFAULT 0
);
-- src/main/resources/data.sql
INSERT INTO teachers (name) VALUES ('Ada'), ('Bo'), ('Cat');
INSERT INTO courses (title, seats, teacher_id) VALUES ('Java', 2, 1), ('Kotlin', 5, 2), ('Go', 0, 3);`,
    out: '$ java -Dstdout.encoding=UTF-8 academy.Application\n逐一讀取 4 次，一次讀取 1 次\n[Summary[title=Go, teacher=Cat], Summary[title=Java, teacher=Ada], Summary[title=Kotlin, teacher=Bo]]\n[Java 進階, Kotlin]\n課程 3 沒有名額，課程 1 名額仍為 2',
    walk: ['三門課各有不同老師，逐一讀取需要 1 + 3 次查詢。', '方法名稱 findBySeatsGreaterThanOrderByTitle 會自動產生查詢；條件複雜時改用 @Query。', 'summaries 只取需要的欄位，不建立 Entity，適合列表。', 'rename 沒有呼叫 save，提交時自動更新並增加 version。', 'reserve 以條件更新避免超賣；第二門失敗時，第一門扣除的名額一併還原。', '範例使用記憶體資料庫，正式環境以 Flyway 執行遷移。'],
    traps: [['spring.jpa.hibernate.ddl-auto=update 用於正式環境', '無法審查與回復，也可能遺漏變更。使用遷移檔與 validate。'], ['Entity 上使用自動產生的 equals 與 toString（含關聯）', '觸發額外查詢或無限遞迴。以編號比較，且不輸出關聯。']],
    task: ['在 Repository 介面寫兩個方法：依 title 是否存在回傳 boolean；依 teacher 的 name 查詢並以 title 排序回傳 List<Course>（使用命名查詢，參數名為 title 與 name）。', c`boolean existsByTitle(String title);
List<Course> findByTeacherNameOrderByTitle(String name);`, ['boolean existsByTitle(String title);', 'List<Course> findByTeacherNameOrderByTitle(String name);'], '關聯屬性可接著寫：Teacher 的 Name。'],
    taskNoRun: true,
    quiz: ['在 @Transactional 方法中修改查出的 Entity，沒有呼叫 save，會更新資料庫嗎？', ['不會', '會，提交時會自動偵測變更', '只有第一次會', '會拋出例外'], 1, '受管理的 Entity 會自動追蹤變更。'],
    test: { cases: ['查詢應一次取得課程與老師。', '最後一個名額只能成功一次。', '舊版本的資料更新時應偵測衝突。'], code: c`package academy;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import jakarta.persistence.Persistence;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

@DataJpaTest
class CourseRepositoryTest {
    @Autowired
    private CourseRepository courses;

    @Autowired
    private TestEntityManager entities;

    private Course course;

    @BeforeEach
    void createCourse() {
        Teacher teacher = entities.persist(new Teacher("Dan"));
        course = entities.persistAndFlush(new Course("Android", 1, teacher));
        entities.clear();
    }

    @Test
    void loadsTeacherTogether() {
        Course loaded = courses.findAllWithTeacher().getFirst();
        assertEquals("Android", loaded.getTitle());
        assertTrue(Persistence.getPersistenceUtil().isLoaded(loaded, "teacher"));
    }

    @Test
    void lastSeatIsReservedOnce() {
        assertEquals(1, courses.reserve(course.getId()));
        assertEquals(0, courses.reserve(course.getId()));
        assertEquals(0, courses.findById(course.getId()).orElseThrow().getSeats());
    }

    @Test
    void detectsConcurrentEdit() {
        Course stale = courses.findById(course.getId()).orElseThrow();
        entities.clear();
        courses.findById(course.getId()).orElseThrow().rename("First");
        entities.flush();
        entities.clear();
        stale.rename("Second");
        assertThrows(ObjectOptimisticLockingFailureException.class, () -> courses.saveAndFlush(stale));
    }
}`, debug: '設定 logging.level.org.hibernate.SQL=debug 查看實際 SQL 與次數。LazyInitializationException 代表在交易結束後才讀取關聯，應在 Service 內先取得，或改查 DTO。', quiz: ['為什麼測試中要呼叫 entities.clear()？', ['刪除資料表', '清除暫存的物件，確保真的由資料庫重新讀取', '關閉連線', '提高速度'], 1, '否則可能只是取回記憶體中的同一個物件。'] }
  },
  'spring-security': {
    why: 'Spring Security 以一連串過濾器在 Controller 之前處理請求。認證（authentication）確認是誰，失敗回傳 401；授權（authorization）決定能做什麼，失敗回傳 403。規則採預設拒絕：明確列出公開路徑，其餘一律需要登入，忘記設定時才不會意外公開。\n\n只檢查角色並不夠，還要確認資料屬於誰，否則改個編號就能讀取別人的成績；這類規則以 @PreAuthorize 或在 Service 檢查。密碼使用 BCrypt 或 Argon2 雜湊，絕不可自行設計。瀏覽器會自動附上 Cookie 與 Basic 憑證，因此供網頁使用時必須保留 CSRF 保護；只有以 Authorization 標頭明確附上權杖的 API 才可關閉。正式系統建議使用 OAuth 2 / OpenID Connect 登入，API 以 resource server 驗證 JWT。登入要限制嘗試次數。',
    code: c`// src/main/java/academy/Application.java
package academy;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class Application {
    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}
// src/main/java/academy/SecurityConfig.java
package academy;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.access.hierarchicalroles.RoleHierarchyImpl;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
    @Bean
    SecurityFilterChain api(HttpSecurity http) {
        return http
            .authorizeHttpRequests(rules -> rules
                .requestMatchers(HttpMethod.GET, "/api/courses").permitAll()
                .requestMatchers("/api/admin/**").hasRole("TEACHER")
                .anyRequest().authenticated())
            // 只供命令列與其他伺服器呼叫；若由瀏覽器使用，必須保留 CSRF 保護
            .csrf(csrf -> csrf.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .httpBasic(Customizer.withDefaults())
            .build();
    }

    @Bean
    static RoleHierarchy roles() {
        return RoleHierarchyImpl.fromHierarchy("ROLE_ADMIN > ROLE_TEACHER");
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    // 示範帳號；正式環境由資料庫或身分服務提供，密碼不可寫在程式中
    @Bean
    UserDetailsService users(PasswordEncoder encoder) {
        var demo = User.builder().passwordEncoder(encoder::encode);
        return new InMemoryUserDetailsManager(
            demo.username("ada").password("demo-ada").roles("STUDENT").build(),
            demo.username("bo").password("demo-bo").roles("STUDENT").build(),
            demo.username("root").password("demo-root").roles("ADMIN").build());
    }
}
// src/main/java/academy/GradeService.java
package academy;

import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;

@Service
public class GradeService {
    private final Map<String, Integer> grades = Map.of("ada", 92, "bo", 58);

    @PreAuthorize("#student == authentication.name or hasRole('TEACHER')")
    public int gradeOf(String student) {
        return grades.getOrDefault(student, 0);
    }
}
// src/main/java/academy/ApiController.java
package academy;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ApiController {
    private final GradeService grades;

    public ApiController(GradeService grades) {
        this.grades = grades;
    }

    @GetMapping("/api/courses")
    public List<String> courses() {
        return List.of("Java", "Kotlin");
    }

    @GetMapping("/api/grades/{student}")
    public Map<String, Object> grade(@PathVariable String student) {
        return Map.of("grade", grades.gradeOf(student));
    }

    @PostMapping("/api/admin/reindex")
    public Map<String, String> reindex(Principal principal) {
        return Map.of("startedBy", principal.getName());
    }
}`,
    out: 'GET /api/courses → 200 ["Java","Kotlin"]\nGET /api/grades/ada → 401\nGET /api/grades/ada [Basic ada:wrong] → 401\nGET /api/grades/ada [Basic ada:demo-ada] → 200 {"grade":92}\nGET /api/grades/bo [Basic ada:demo-ada] → 403 {"timestamp":"…","status":403,"error":"Forbidden","path":"/api/grades/bo"}\nGET /api/grades/bo [Basic root:demo-root] → 200 {"grade":58}\nPOST /api/admin/reindex [Basic ada:demo-ada] → 403 {"timestamp":"…","status":403,"error":"Forbidden","path":"/api/admin/reindex"}\nPOST /api/admin/reindex [Basic root:demo-root] → 200 {"startedBy":"root"}\nGET /not-listed → 401',
    walk: ['中括號內是以 HTTP Basic 登入的示範帳號。', '規則由上而下比對，anyRequest 必須放在最後。', 'ada 可看自己的成績，看 bo 的則得到 403。', '角色階層讓 ADMIN 自動擁有 TEACHER 的權限。', '未列出的路徑也需要登入，因此回傳 401。', '編碼後的密碼以 {bcrypt} 開頭，日後可逐步更換演算法。', '@EnableMethodSecurity 讓 Service 的規則不論由哪個入口呼叫都有效。'],
    traps: [['直接 csrf.disable() 讓表單能送出', '以 Cookie 登入的網站會受到偽造請求攻擊。保留保護，並在表單附上權杖。'], ['只在畫面隱藏刪除按鈕', '仍可直接送出請求。後端必須檢查權限與擁有者。']],
    task: ['寫方法標註，限制只有 TEACHER，或 #owner 等於登入名稱時可執行；方法為 public void delete(String owner)，內容留空。', c`@PreAuthorize("hasRole('TEACHER') or #owner == authentication.name")
public void delete(String owner) {
}`, ['@PreAuthorize(', "hasRole('TEACHER')", '#owner == authentication.name', 'public void delete(String owner)'], '以 # 加參數名稱取得方法參數。'],
    taskPre: 'import org.springframework.security.access.prepost.PreAuthorize;',
    quiz: ['已登入的學生讀取其他學生成績，應回傳哪個狀態碼？', ['401', '403', '500', '302'], 1, '身分已確認，但沒有權限。'],
    test: { cases: ['本人與老師應能查看成績。', '公開路徑不需登入；未列出的路徑預設需要登入。', '未登入回傳 401，權限不足回傳 403。'], code: c`package academy;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class SecurityRulesTest {
    @Autowired
    private MockMvc mvc;

    @ParameterizedTest
    @CsvSource({"ada, STUDENT, 200", "bo, STUDENT, 403", "tina, TEACHER, 200", "root, ADMIN, 200"})
    void onlyOwnerOrTeacherSeesGrade(String name, String role, int expected) throws Exception {
        mvc.perform(get("/api/grades/ada").with(user(name).roles(role))).andExpect(status().is(expected));
    }

    @Test
    void anonymousRequests() throws Exception {
        mvc.perform(get("/api/courses")).andExpect(status().isOk());
        mvc.perform(get("/api/grades/ada")).andExpect(status().isUnauthorized());
        mvc.perform(get("/future-feature")).andExpect(status().isUnauthorized());
    }

    @Test
    void adminRulesApplyToEveryMethod() throws Exception {
        mvc.perform(post("/api/admin/reindex").with(user("ada").roles("STUDENT"))).andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/reindex").with(user("tina").roles("TEACHER"))).andExpect(status().isOk());
    }

    @Test
    void checksRealPassword() throws Exception {
        mvc.perform(get("/api/grades/ada").with(httpBasic("ada", "demo-ada"))).andExpect(status().isOk());
        mvc.perform(get("/api/grades/ada").with(httpBasic("ada", "wrong"))).andExpect(status().isUnauthorized());
    }
}`, debug: '設定 logging.level.org.springframework.security=trace 可看到經過的過濾器與拒絕原因。POST 一律 403 而 GET 正常，通常是缺少 CSRF 權杖。', quiz: ['為什麼要測試不存在的 /future-feature？', ['檢查 404 頁面', '確認新路徑預設受到保護', '測試效能', '產生紀錄'], 1, '有人把 anyRequest 改成 permitAll 時，測試會立即失敗。'] }
  },
  'observability-deploy': {
    why: '程式部署後，需要回答「是否正常」與「為什麼變慢」。Spring Boot Actuator 提供健康檢查、指標與設定資訊；只公開必要端點，其餘限制在內部網路。健康檢查分兩種：liveness 失敗代表程式應重新啟動，因此不可檢查資料庫，否則資料庫中斷會讓所有程式不斷重啟；readiness 失敗則只是暫時不接收流量。\n\n紀錄每個請求都帶有編號（trace id），並輸出結構化 JSON 方便搜尋，但不可包含密碼、權杖與個資。指標標籤的值必須有限，不可放使用者編號。部署時設定由環境變數提供，映像檔分層以加快更新，以非 root 使用者執行，並啟用 graceful shutdown 讓處理中的請求完成。新版本先少量放行，觀察錯誤率與延遲，並保留可立即回復的方法。',
    code: c`// src/main/kotlin/academy/Application.kt
package academy

import io.micrometer.core.instrument.MeterRegistry
import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean
import org.slf4j.LoggerFactory
import org.slf4j.MDC
import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.boot.context.properties.ConfigurationPropertiesScan
import org.springframework.boot.health.contributor.Health
import org.springframework.boot.health.contributor.HealthIndicator
import org.springframework.boot.runApplication
import org.springframework.stereotype.Component
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.filter.OncePerRequestFilter

@SpringBootApplication
@ConfigurationPropertiesScan
class Application

fun main(args: Array<String>) {
    runApplication<Application>(*args)
}

@ConfigurationProperties("payment")
data class PaymentSettings(val provider: String, val maxCents: Long = 100_000) {
    init {
        require(maxCents > 0) { "payment.max-cents 必須大於 0" }
    }
}

@Component
class PaymentGateway : HealthIndicator {
    val available = AtomicBoolean(true)

    override fun health(): Health =
        if (available.get()) Health.up().build() else Health.outOfService().withDetail("reason", "付款服務中斷").build()
}

@Component
class RequestIdFilter : OncePerRequestFilter() {
    override fun doFilterInternal(request: HttpServletRequest, response: HttpServletResponse, chain: FilterChain) {
        val id = request.getHeader("X-Request-Id")?.takeIf { it.matches(Regex("[\\w-]{1,64}")) } ?: UUID.randomUUID().toString()
        response.setHeader("X-Request-Id", id)
        MDC.putCloseable("requestId", id).use { chain.doFilter(request, response) }
    }
}

@RestController
class PaymentController(
    private val settings: PaymentSettings, private val gateway: PaymentGateway, private val registry: MeterRegistry,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    @PostMapping("/payments")
    fun pay(@RequestParam cents: Long): Map<String, Any> {
        val result = if (cents in 1..settings.maxCents) "accepted" else "rejected"
        registry.counter("payments", "result", result).increment()
        log.info("payment result={}", result)
        return mapOf("provider" to settings.provider, "result" to result)
    }

    @PostMapping("/simulate-outage")
    fun outage() = gateway.available.set(false)
}
# src/main/resources/application.yml
server:
  shutdown: graceful
spring:
  lifecycle:
    timeout-per-shutdown-phase: 20s
payment:
  provider: §{PAYMENT_PROVIDER:sandbox}
management:
  endpoints:
    web:
      exposure:
        include: health,metrics
  endpoint:
    health:
      probes:
        enabled: true
      group:
        readiness:
          include: readinessState,paymentGateway
logging:
  pattern:
    console: "%-5level [%X{requestId}] %logger{0} - %msg%n"
# Dockerfile
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY . .
RUN ./gradlew --no-daemon bootJar && java -Djarmode=tools -jar build/libs/academy.jar extract --layers --destination /layers

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system --uid 10001 academy
COPY --from=build /layers/dependencies/ ./
COPY --from=build /layers/spring-boot-loader/ ./
COPY --from=build /layers/snapshot-dependencies/ ./
COPY --from=build /layers/application/ ./
USER 10001
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "academy.jar"]`,
    out: 'POST /payments?cents=900 → 200 {"provider":"sandbox","result":"accepted"}\nPOST /payments?cents=0 → 200 {"provider":"sandbox","result":"rejected"}\nGET /actuator/metrics/payments?tag=result:accepted → 200 {"availableTags":[],"measurements":[{"statistic":"COUNT","value":1.0}],"name":"payments"}\nGET /actuator/health/liveness → 200 {"status":"UP"}\nGET /actuator/health/readiness → 200 {"status":"UP"}\nPOST /simulate-outage → 200\nGET /actuator/health/liveness → 200 {"status":"UP"}\nGET /actuator/health/readiness → 503 {"status":"OUT_OF_SERVICE"}\nGET /actuator/env → 404 {"timestamp":"…","status":404,"error":"Not Found","path":"/actuator/env"}',
    walk: ['PaymentSettings 在啟動時檢查設定，錯誤時立即失敗。', '付款服務中斷後，readiness 回傳 503 停止接收流量，liveness 仍為 200，不會重啟。', '指標標籤只有 accepted 與 rejected 兩種值。', '請求編號經過格式檢查，避免偽造紀錄內容；離開時由 use 清除。', 'env 端點未公開，因此回傳 404。', 'Dockerfile 將不常變動的套件放在前面，更新程式時只需傳送最後一層。'],
    traps: [['management.endpoints.web.exposure.include=*', '可能公開設定、heap dump 等敏感資料。只列出需要的端點。'], ['以 latest 標籤部署映像檔', '無法確認版本，也難以回復。使用 commit 或版本號。']],
    task: ['寫函式 fun safeRequestId(value: String?): String?：只有符合 [\\w-]{1,64} 時回傳，否則回傳 null。', c`fun safeRequestId(value: String?): String? =
    value?.takeIf { it.matches(Regex("[\\w-]{1,64}")) }`, ['value?.takeIf', 'it.matches(', 'Regex("[\\\\w-]{1,64}")'], 'matches 要求整段文字都符合。'],
    quiz: ['為什麼 liveness 不應檢查資料庫？', ['檢查太慢', '資料庫中斷時重啟程式無法解決，還會讓情況惡化', '資料庫不支援', '會外洩密碼'], 1, '外部服務狀態應反映在 readiness。'],
    test: { alone: true, cases: ['錯誤率正常時應繼續放行。', '請求數太少不可下結論；剛好等於門檻。', '錯誤率或延遲超過門檻時應回復。'], code: c`import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class CanaryTest {
    enum class Decision { WAIT, CONTINUE, ROLLBACK }

    data class Sample(val requests: Int, val errors: Int, val p95Millis: Int) {
        init {
            require(errors in 0..requests) { "errors must not exceed requests" }
        }
    }

    private fun decide(sample: Sample): Decision = when {
        sample.requests < 100 -> Decision.WAIT
        sample.errors * 100L > sample.requests -> Decision.ROLLBACK
        sample.p95Millis > 500 -> Decision.ROLLBACK
        else -> Decision.CONTINUE
    }

    @ParameterizedTest
    @CsvSource(
        "99, 99, 9000, WAIT",
        "100, 0, 200, CONTINUE",
        "100, 1, 500, CONTINUE",
        "100, 2, 200, ROLLBACK",
        "1000, 11, 200, ROLLBACK",
        "1000, 0, 501, ROLLBACK",
        "2000000000, 20000000, 100, CONTINUE",
    )
    fun decidesFromMetrics(requests: Int, errors: Int, p95: Int, expected: Decision) {
        assertEquals(expected, decide(Sample(requests, errors, p95)))
    }

    @ParameterizedTest
    @CsvSource("10, 11", "10, -1")
    fun rejectsImpossibleSamples(requests: Int, errors: Int) {
        assertFailsWith<IllegalArgumentException> { Sample(requests, errors, 1) }
    }
}`, debug: '以請求編號搜尋同一次請求的所有紀錄。容器反覆重啟時，查看 liveness 是否檢查了外部服務、啟動時間是否超過限制，以及是否因記憶體不足被終止（exit code 137）。', quiz: ['為什麼請求數很少時要回傳 WAIT？', ['節省費用', '一兩次錯誤就會造成很高的比例，容易誤判', '等待使用者登入', '避免溢位'], 1, '樣本足夠時，錯誤率才有意義。'] }
  }
};
