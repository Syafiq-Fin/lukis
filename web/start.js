start().catch((e) => {
  $('boot').textContent = 'Could not open Lukis. ' + e.message;
  console.error(e);
});
