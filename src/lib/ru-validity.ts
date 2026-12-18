/** Short Russian messages for native HTML constraint validation. */
export function setRussianValidity(input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  if (input.validity.valid) {
    input.setCustomValidity("");
    return;
  }
  if (input.validity.valueMissing) {
    input.setCustomValidity("Заполните это поле.");
    return;
  }
  if (input.validity.typeMismatch) {
    input.setCustomValidity(
      input.type === "email"
        ? "Введите корректный email."
        : input.type === "url"
          ? "Введите корректный адрес (URL)."
          : "Проверьте формат значения.",
    );
    return;
  }
  if (input.validity.rangeUnderflow || input.validity.rangeOverflow) {
    input.setCustomValidity("Значение вне допустимого диапазона.");
    return;
  }
  if (input.validity.tooLong) {
    input.setCustomValidity("Слишком длинный текст.");
    return;
  }
  if (input.validity.tooShort) {
    input.setCustomValidity("Слишком короткий текст.");
    return;
  }
  input.setCustomValidity("Проверьте это поле.");
}

export function clearCustomValidity(
  input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
) {
  input.setCustomValidity("");
}
