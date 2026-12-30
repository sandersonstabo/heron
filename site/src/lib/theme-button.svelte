<script lang="ts">
  const is_dark = () => getComputedStyle(document.documentElement).getPropertyValue("--negative").trim() === "1";

  const turn = () => {
    const theme = is_dark() ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  };
</script>

<button onclick={turn} aria-label="Switch between light and dark" title="Switch between light and dark">
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
  </svg>
</button>

<style>
  button { display: grid; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer; }
</style>
