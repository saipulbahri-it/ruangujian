import { test, expect } from "@playwright/test";

const key = "ruang-ujian:workspace:v1";
test("navigasi, filter, tutup dialog, batal draft, ulangi simulasi dan 404", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Filter mata pelajaran").selectOption("Seni Rupa");
  await expect(page.getByRole("article")).toHaveCount(1);
  await page
    .getByRole("navigation", { name: "Navigasi utama" })
    .getByRole("link", { name: "Bank soal", exact: true })
    .click();
  await page
    .getByLabel("Mata pelajaran", { exact: true })
    .selectOption("Seni Rupa");
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.getByRole("button", { name: "Tambah soal", exact: true }).click();
  await page.getByRole("button", { name: "Tutup dialog", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page
    .getByRole("navigation", { name: "Navigasi utama" })
    .getByRole("link", { name: "Buat ujian", exact: true })
    .click();
  await page.getByRole("link", { name: "Batal", exact: true }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/simulasi?ujian=seni-demo");
  await page
    .getByRole("button", { name: "Mulai simulasi", exact: true })
    .click();
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Lanjut", exact: true }).click();
  await page
    .getByRole("button", { name: "Tinjau jawaban", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Selesaikan simulasi", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Ulangi simulasi", exact: true })
    .click();
  await page.getByRole("button", { name: "Mulai ulang", exact: true }).click();
  await expect(page.getByRole("radio").first()).not.toBeChecked();
  await expect(page.getByText("0 dari 2", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: /Beranda/ }).click();
  await expect(page).toHaveURL("/");
  const response = await page.goto("/tidak-ada");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Halaman tidak ditemukan" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Buka ruang guru", exact: true })
    .click();
  await expect(page).toHaveURL("/");
});

test("hapus draft membersihkan percobaan terkait, tanpa menghapus bank soal", async ({
  page,
}) => {
  await page.goto("/simulasi?ujian=seni-demo");
  await page
    .getByRole("button", { name: "Mulai simulasi", exact: true })
    .click();
  await page.goto("/");
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "Mengenal warna dan pola" }),
    })
    .getByRole("button", { name: /Hapus/ })
    .click();
  await page.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Mengenal warna dan pola" }),
  ).toBeVisible();
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "Mengenal warna dan pola" }),
    })
    .getByRole("button", { name: /Hapus/ })
    .click();
  await page.getByRole("button", { name: "Hapus draft", exact: true }).click();
  const state = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!),
    key,
  );
  expect(state.exams).toHaveLength(1);
  expect(state.questions).toHaveLength(6);
  expect(state.attempts["seni-demo"]).toBeUndefined();
  await page.goto("/simulasi?ujian=seni-demo");
  await expect(
    page.getByRole("heading", { name: "Draft ujian tidak ditemukan" }),
  ).toBeVisible();
});

test("bank soal: validasi, simpan, edit, cari, refresh, dan hapus", async ({
  page,
}) => {
  await page.goto("/bank-soal");
  await page.getByRole("button", { name: "Tambah soal", exact: true }).click();
  await page
    .getByLabel("Pertanyaan", { exact: true })
    .fill("Apa contoh sikap baik saat belajar bersama?");
  for (const letter of ["A", "B", "C", "D"])
    await page.getByLabel(`Pilihan ${letter}`, { exact: true }).fill("Sama");
  await page.getByRole("button", { name: "Simpan soal", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "berbeda",
  );
  for (const [i, letter] of ["A", "B", "C", "D"].entries())
    await page
      .getByLabel(`Pilihan ${letter}`, { exact: true })
      .fill(`Pilihan berbeda ${i}`);
  await page.getByRole("button", { name: "Simpan soal", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.getByLabel("Cari pertanyaan").fill("belajar bersama");
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("button", { name: /Edit soal/ }).click();
  await page
    .getByLabel("Pertanyaan", { exact: true })
    .fill("Apa manfaat bekerja sama dengan teman di kelas?");
  await page.getByRole("button", { name: "Simpan soal", exact: true }).click();
  await page.reload();
  await page.getByLabel("Cari pertanyaan").fill("manfaat bekerja sama");
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("button", { name: /Hapus soal/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Hapus soal", exact: true })
    .click();
  await expect(page.getByText("Belum ada soal yang cocok")).toBeVisible();
});

test("draft divalidasi dan snapshot tetap setelah bank soal diedit/dihapus", async ({
  page,
}) => {
  await page.goto("/ujian/baru");
  await page.getByLabel("Nama ujian").fill("Ujian snapshot kelas IV");
  await page.getByRole("button", { name: "Simpan draft ujian" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "setidaknya satu soal",
  );
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Simpan draft ujian" }).click();
  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { name: "Ujian snapshot kelas IV" }),
  ).toBeVisible();
  await page.goto("/bank-soal");
  await page.getByRole("button", { name: "Edit soal 1", exact: true }).click();
  await page
    .getByLabel("Pertanyaan", { exact: true })
    .fill("Pertanyaan baru yang tidak mengubah snapshot ujian.");
  await page.getByRole("button", { name: "Simpan soal", exact: true }).click();
  await page.getByRole("button", { name: "Hapus soal 1", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Hapus soal", exact: true })
    .click();
  await page.goto("/");
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "Ujian snapshot kelas IV" }),
    })
    .getByRole("link", { name: /Coba sebagai siswa/ })
    .click();
  await page
    .getByRole("button", { name: "Mulai simulasi", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Lambang sila pertama Pancasila adalah …",
    }),
  ).toBeVisible();
});

test("siswa: jawaban dan ragu-ragu bertahan setelah refresh, review dan final lokal", async ({
  page,
}) => {
  await page.goto("/simulasi?ujian=pancasila-demo");
  await page
    .getByRole("button", { name: "Mulai simulasi", exact: true })
    .click();
  await page.getByRole("radio", { name: "A. Bintang", exact: true }).check();
  await page.getByLabel("Tandai ragu-ragu").check();
  const endsAt = await page.evaluate(
    (k) =>
      JSON.parse(localStorage.getItem(k)!).attempts["pancasila-demo"].endsAt,
    key,
  );
  await page.reload();
  await expect(
    page.getByRole("radio", { name: "A. Bintang", exact: true }),
  ).toBeChecked();
  await expect(page.getByLabel("Tandai ragu-ragu")).toBeChecked();
  expect(
    await page.evaluate(
      (k) =>
        JSON.parse(localStorage.getItem(k)!).attempts["pancasila-demo"].endsAt,
      key,
    ),
  ).toBe(endsAt);
  await page.getByRole("button", { name: "Nomor soal", exact: true }).click();
  await page
    .getByRole("button", { name: "Soal 4, kosong", exact: true })
    .click();
  await page
    .getByLabel("Jawabanmu")
    .fill("Membersihkan kelas bersama teman-teman.");
  await page
    .getByRole("button", { name: "Tinjau jawaban", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Kosong");
  await page.getByRole("button", { name: "Periksa lagi" }).click();
  await expect(page.getByLabel("Jawabanmu")).toHaveValue(
    "Membersihkan kelas bersama teman-teman.",
  );
  await page
    .getByRole("button", { name: "Tinjau jawaban", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Selesaikan simulasi", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Simulasi selesai", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/belum dikumpulkan ke server/)).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Simulasi selesai", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ulangi simulasi" }).click();
  await page.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Simulasi selesai", exact: true }),
  ).toBeVisible();
});

test("filter mapel mengosongkan pilihan yang tidak sesuai", async ({
  page,
}) => {
  await page.goto("/ujian/baru");
  await page.getByRole("checkbox").first().check();
  await page
    .getByLabel("Mata pelajaran", { exact: true })
    .selectOption("Seni Rupa");
  await expect(page.getByText("0 dipilih", { exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
});

test("data rusak dapat dipulihkan dan pencarian kosong punya arahan", async ({
  page,
}) => {
  await page.addInitScript((k) => localStorage.setItem(k, "invalid"), key);
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Data demo tidak dapat dibaca",
  );
  await page.getByRole("button", { name: "Pulihkan data contoh" }).click();
  await expect(page.getByRole("heading", { name: "Ujian Anda" })).toBeVisible();
  await page.getByLabel("Cari ujian", { exact: true }).fill("tidak ada");
  await expect(
    page.getByRole("heading", { name: "Belum ada ujian yang cocok" }),
  ).toBeVisible();
});

test("gagal menyimpan tidak menampilkan keberhasilan", async ({ page }) => {
  await page.goto("/simulasi?ujian=seni-demo");
  await page
    .getByRole("button", { name: "Mulai simulasi", exact: true })
    .click();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await page.getByRole("radio").first().click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Perubahan belum tersimpan",
  );
  await expect(page.getByRole("radio").first()).not.toBeChecked();
});

test("waktu habis mengunci jawaban dan mempertahankan jawaban lama", async ({
  page,
}) => {
  await page.goto("/simulasi?ujian=seni-demo");
  await page
    .getByRole("button", { name: "Mulai simulasi", exact: true })
    .click();
  await page.getByRole("radio").first().check();
  await page.evaluate((k) => {
    const data = JSON.parse(localStorage.getItem(k)!);
    data.attempts["seni-demo"].endsAt = 1;
    localStorage.setItem(k, JSON.stringify(data));
  }, key);
  await page.reload();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Waktu simulasi habis",
  );
  await expect(page.getByRole("radio").first()).toBeDisabled();
  await expect(page.getByRole("radio").first()).toBeChecked();
});

test("keyboard: skip link, dialog Escape, dan focus kembali", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/bank-soal");
  expect(
    await page
      .getByRole("navigation", { name: "Navigasi utama" })
      .getByRole("link")
      .first()
      .evaluate((el) => getComputedStyle(el).transitionProperty),
  ).toBe("none");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Lewati navigasi" }),
  ).toBeFocused();
  const add = page.getByRole("button", { name: "Tambah soal", exact: true });
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Tutup dialog", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    page.getByRole("button", { name: "Simpan soal", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(add).toBeFocused();
});

for (const width of [320, 390, 768, 1440]) {
  test(`layout ${width}px tanpa overflow dan target minimal`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    for (const path of [
      "/",
      "/bank-soal",
      "/ujian/baru",
      "/simulasi?ujian=pancasila-demo",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBeTruthy();
      const small = await page
        .locator(
          "button, a.btn, input:not([type=checkbox]):not([type=radio]), select",
        )
        .evaluateAll((elements) =>
          elements
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && (r.height < 44 || r.width < 44);
            })
            .map((el) => el.textContent),
        );
      expect(small).toEqual([]);
    }
    await page
      .getByRole("button", { name: "Mulai simulasi", exact: true })
      .click();
    await expect(page.getByRole("radio").first()).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
  });
}
