function lotlSignIn(result) {
    const form = document.getElementById("login");
    form.elements.credential.value = result.credential;
    form.requestSubmit();
}
