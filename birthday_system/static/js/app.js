document.addEventListener("DOMContentLoaded", function () {
  if (localStorage.getItem("sidebarCollapsed") === "true") {
    document.body.classList.add("sidebar-collapsed");
  }

  var sidebarToggle = document.getElementById("sidebar-toggle");
  if (sidebarToggle) {
    sidebarToggle.addEventListener("click", function () {
      document.body.classList.toggle("sidebar-collapsed");
      localStorage.setItem(
        "sidebarCollapsed",
        document.body.classList.contains("sidebar-collapsed") ? "true" : "false"
      );
    });
  }

  var currentPath = window.location.pathname.replace(/\/$/, "") || "/";
  document.querySelectorAll(".app-sidebar .nav-link").forEach(function (link) {
    var href = (link.getAttribute("href") || "").replace(/\/$/, "") || "/";
    if (href === "/" ? currentPath === "/" : currentPath.indexOf(href) === 0) {
      link.classList.add("active");
    }
  });

  document.querySelectorAll("[data-copy-message]").forEach(function (button) {
    button.addEventListener("click", function () {
      var message = button.getAttribute("data-copy-message") || "";
      navigator.clipboard.writeText(message).then(function () {
        var original = button.innerHTML;
        button.innerHTML = '<i class="bi bi-check2 me-1"></i> Copiado';
        setTimeout(function () {
          button.innerHTML = original;
        }, 1600);
      });
    });
  });

  var managerMessageModal = document.getElementById("modal-mensaje-jefe-staff");
  if (managerMessageModal) {
    managerMessageModal.addEventListener("show.bs.modal", function (event) {
      var button = event.relatedTarget;
      var form = document.getElementById("form-mensaje-jefe-staff");
      var nameEl = document.getElementById("mensaje-jefe-nombre");
      var textarea = document.getElementById("mensaje-jefe-texto");
      form.setAttribute("action", button.getAttribute("data-employee-action") || "");
      nameEl.textContent = button.getAttribute("data-employee-name") || "—";
      textarea.value = button.getAttribute("data-manager-message") || "";
    });
  }

  var whatsappManagerModal = document.getElementById("modal-enviar-jefe-staff");
  var whatsappManagerForm = document.getElementById("form-enviar-jefe-staff");
  var whatsappManagerName = document.getElementById("whatsapp-manager-name");
  var whatsappManagerArea = document.getElementById("whatsapp-manager-area");
  var whatsappManagerPhone = document.getElementById("whatsapp-manager-phone");
  var whatsappEmployeeName = document.getElementById("whatsapp-staff-employee");
  var whatsappMessagePreview = document.getElementById("whatsapp-message-preview");
  var whatsappEmployee = { name: "", date: "" };

  function buildWhatsappManagerMessage() {
    var managerName = whatsappManagerName && whatsappManagerName.value
      ? whatsappManagerName.value.trim()
      : "[NOMBRE DEL JEFE]";
    var employeeName = whatsappEmployee.name || "[NOMBRE DEL COLABORADOR]";
    var birthdayDate = whatsappEmployee.date || "la fecha seleccionada";
    return "Hola, " + managerName + ".\n\n" +
      "El cumpleaños de " + employeeName + " está programado para el " + birthdayDate + " y queremos hacer de esta fecha un momento especial.\n\n" +
      "Nos gustaría incluir un mensaje personalizado de tu parte dentro de la tarjeta de cumpleaños que recibirá. Puedes escribir unas palabras de agradecimiento, reconocimiento o buenos deseos.\n\n" +
      "Cuando tengas el mensaje, por favor envíamelo por este chat para pegarlo en el sistema y agregarlo al correo de felicitación.\n\n" +
      "¡Gracias por ayudarnos a hacer de esta celebración algo memorable!";
  }

  function updateWhatsappPreview() {
    if (whatsappMessagePreview) {
      whatsappMessagePreview.textContent = buildWhatsappManagerMessage();
    }
  }

  function fillManagerContactFromPhone() {
    if (!whatsappManagerPhone) {
      return;
    }
    var option = null;
    document.querySelectorAll("#jefes-guardados option").forEach(function (item) {
      if (item.value === whatsappManagerPhone.value) {
        option = item;
      }
    });
    if (option) {
      whatsappManagerName.value = option.getAttribute("data-name") || "";
      whatsappManagerArea.value = option.getAttribute("data-area") || "";
      updateWhatsappPreview();
    }
  }

  if (whatsappManagerModal) {
    whatsappManagerModal.addEventListener("show.bs.modal", function (event) {
      var button = event.relatedTarget;
      whatsappEmployee = {
        name: button.getAttribute("data-employee-name") || "",
        date: button.getAttribute("data-employee-date") || ""
      };
      whatsappEmployeeName.textContent = whatsappEmployee.name || "—";
      whatsappManagerName.value = "";
      whatsappManagerArea.value = "";
      whatsappManagerPhone.value = "";
      updateWhatsappPreview();
    });
  }

  [whatsappManagerName, whatsappManagerArea, whatsappManagerPhone].forEach(function (input) {
    if (input) {
      input.addEventListener("input", function () {
        if (input === whatsappManagerPhone) {
          fillManagerContactFromPhone();
        }
        updateWhatsappPreview();
      });
    }
  });

  if (whatsappManagerForm) {
    whatsappManagerForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var payload = {
        nombre: whatsappManagerName.value,
        area: whatsappManagerArea.value,
        telefono: whatsappManagerPhone.value
      };
      fetch("/api/staff/jefes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(function (response) { return response.json().then(function (body) { return { ok: response.ok, body: body }; }); })
        .then(function (result) {
          if (!result.ok || !result.body.exito) {
            window.alert((result.body && result.body.mensaje) || "No fue posible guardar el contacto.");
            return;
          }
          var contacto = result.body.contacto;
          var datalist = document.getElementById("jefes-guardados");
          if (datalist) {
            var existing = null;
            datalist.querySelectorAll("option").forEach(function (item) {
              if (item.value === contacto.telefono) {
                existing = item;
              }
            });
            var option = existing || document.createElement("option");
            option.value = contacto.telefono;
            option.setAttribute("data-name", contacto.nombre);
            option.setAttribute("data-area", contacto.area || "");
            option.textContent = contacto.nombre + (contacto.area ? " - " + contacto.area : "");
            if (!existing) {
              datalist.appendChild(option);
            }
          }
          var url = "https://wa.me/" + encodeURIComponent(contacto.telefono) + "?text=" + encodeURIComponent(buildWhatsappManagerMessage());
          window.open(url, "_blank");
        })
        .catch(function () {
          window.alert("No fue posible guardar el contacto del jefe.");
        });
    });
  }

  var staffPreviewModal = document.getElementById("modal-preparar-tarjeta-staff");
  var staffPreviewForm = document.getElementById("form-preparar-tarjeta-staff");
  var staffPreviewGreeting = document.getElementById("preview-staff-greeting");
  var staffPreviewCompanyMessage = document.getElementById("preview-staff-company-message");
  var staffPreviewManagerMessage = document.getElementById("preview-staff-manager-message");
  var staffPreviewCardImage = document.getElementById("preview-staff-card-image");
  var staffPreviewCardLoading = document.getElementById("preview-staff-card-loading");

  function updateStaffPreviewModal() {
    if (!staffPreviewModal) {
      return;
    }
  }

  if (staffPreviewModal) {
    staffPreviewModal.addEventListener("show.bs.modal", function (event) {
      var button = event.relatedTarget;
      var name = button.getAttribute("data-employee-name") || "";
      var email = button.getAttribute("data-employee-email") || "—";
      var company = button.getAttribute("data-employee-company") || "—";
      var cargo = button.getAttribute("data-employee-cargo") || "—";
      var previewUrl = button.getAttribute("data-preview-url") || "";

      staffPreviewForm.setAttribute("action", button.getAttribute("data-employee-action") || "");
      document.getElementById("preview-staff-name-meta").textContent = name || "—";
      document.getElementById("preview-staff-email-meta").textContent = email;
      document.getElementById("preview-staff-company-meta").textContent = company;
      document.getElementById("preview-staff-cargo-meta").textContent = cargo || "—";
      staffPreviewGreeting.value = "Hola, esperamos que tengas un día maravilloso.";
      staffPreviewCompanyMessage.value = button.getAttribute("data-company-message") ||
        "En este día tan especial, CONTRATE te envía un cordial saludo de feliz cumpleaños. Valoramos tu dedicación y el aporte que haces a nuestro equipo. Te deseamos un excelente año con nuevas oportunidades y momentos inolvidables.";
      staffPreviewManagerMessage.value = button.getAttribute("data-manager-message") || "";

      if (staffPreviewCardImage && staffPreviewCardLoading) {
        staffPreviewCardImage.classList.add("d-none");
        staffPreviewCardLoading.textContent = "Generando tarjeta con plantilla de la empresa...";
        staffPreviewCardLoading.classList.remove("d-none");
        if (previewUrl) {
          staffPreviewCardImage.onload = function () {
            staffPreviewCardLoading.classList.add("d-none");
            staffPreviewCardImage.classList.remove("d-none");
          };
          staffPreviewCardImage.onerror = function () {
            staffPreviewCardImage.classList.add("d-none");
            staffPreviewCardLoading.textContent = "No se pudo generar la vista previa. Verifique que exista una plantilla activa para " + company + ".";
          };
          staffPreviewCardImage.src = previewUrl + "?t=" + Date.now();
        }
      }

      updateStaffPreviewModal();
    });
  }

  [staffPreviewGreeting, staffPreviewCompanyMessage, staffPreviewManagerMessage].forEach(function (input) {
    if (input) {
      input.addEventListener("input", updateStaffPreviewModal);
    }
  });

  var editMessageModal = document.getElementById("modal-editar-mensaje");
  if (editMessageModal) {
    editMessageModal.addEventListener("show.bs.modal", function (event) {
      var button = event.relatedTarget;
      document.getElementById("form-editar-mensaje").setAttribute("action", button.getAttribute("data-message-action") || "");
      document.getElementById("edit-message-name").value = button.getAttribute("data-message-name") || "";
      document.getElementById("edit-message-body").value = button.getAttribute("data-message-body") || "";
    });
  }

  var replaceTemplateModal = document.getElementById("modal-reemplazar-plantilla");
  if (replaceTemplateModal) {
    replaceTemplateModal.addEventListener("show.bs.modal", function (event) {
      var button = event.relatedTarget;
      document.getElementById("form-reemplazar-plantilla").setAttribute("action", button.getAttribute("data-template-action") || "");
      document.getElementById("replace-template-name").value = button.getAttribute("data-template-name") || "";
      document.getElementById("replace-template-file").value = "";
    });
  }

  var bulkPanel = document.querySelector("[data-mision-date]");
  var draftButton = document.getElementById("btn-mision-bulk-drafts");
  var sendButton = document.getElementById("btn-mision-bulk-send");
  var progressBox = document.getElementById("mision-bulk-progress");
  var progressText = document.getElementById("mision-bulk-progress-text");
  var progressCount = document.getElementById("mision-bulk-progress-count");
  var progressBar = document.getElementById("mision-bulk-progress-bar");
  var progressResult = document.getElementById("mision-bulk-progress-result");

  function setBulkProgress(current, total, text) {
    var percent = total ? Math.round((current / total) * 100) : 0;
    progressBox.classList.remove("d-none");
    progressText.textContent = text;
    progressCount.textContent = current + " / " + total;
    progressBar.style.width = percent + "%";
  }

  function processMisionBulk(send) {
    if (!bulkPanel) {
      return;
    }
    var fecha = bulkPanel.getAttribute("data-mision-date") || "";
    progressResult.textContent = "";
    setBulkProgress(0, 0, "Consultando cumpleañeros...");

    fetch("/api/mision/cumpleaneros?fecha=" + encodeURIComponent(fecha))
      .then(function (response) { return response.json(); })
      .then(function (payload) {
        var people = payload.datos || [];
        if (!people.length) {
          setBulkProgress(0, 0, "No hay cumpleañeros para procesar.");
          progressResult.textContent = "No se encontraron colaboradores Misión con cumpleaños en la fecha seleccionada.";
          return;
        }

        if (send && !window.confirm("¿Está seguro que desea enviar " + people.length + " correos de cumpleaños?")) {
          setBulkProgress(0, people.length, "Proceso cancelado.");
          progressResult.textContent = "El envío masivo fue cancelado por el usuario.";
          return;
        }

        var index = 0;
        var ok = 0;
        var errors = 0;
        var errorDetails = [];

        function next() {
          if (index >= people.length) {
            setBulkProgress(people.length, people.length, "Proceso finalizado.");
            progressResult.textContent = send
              ? ok + " correo(s) enviados correctamente. Errores: " + errors + "."
              : ok + " borrador(es) creados correctamente. Errores: " + errors + ".";
            if (errorDetails.length) {
              progressResult.textContent += " Revise: " + errorDetails.slice(0, 3).join(" | ");
              if (errorDetails.length > 3) {
                progressResult.textContent += " y " + (errorDetails.length - 3) + " error(es) más.";
              }
            }
            return;
          }

          var person = people[index];
          setBulkProgress(index + 1, people.length, "Procesando " + (index + 1) + " de " + people.length + ": " + person.nombre);

          fetch("/api/empleados/" + encodeURIComponent(person.id) + "/outlook", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ send: send })
          })
            .then(function (response) { return response.json().then(function (body) { return { ok: response.ok, body: body }; }); })
            .then(function (result) {
              if (result.ok && result.body.exito) {
                ok += 1;
              } else {
                errors += 1;
                errorDetails.push(person.nombre + ": " + ((result.body && result.body.mensaje) || "No se pudo procesar."));
              }
              index += 1;
              setTimeout(next, 1400);
            })
            .catch(function () {
              errors += 1;
              errorDetails.push(person.nombre + ": error de conexión con la aplicación.");
              index += 1;
              setTimeout(next, 1400);
            });
        }

        next();
      })
      .catch(function () {
        setBulkProgress(0, 0, "Error al consultar cumpleañeros.");
        progressResult.textContent = "No fue posible iniciar el proceso masivo.";
      });
  }

  if (draftButton) {
    draftButton.addEventListener("click", function () {
      processMisionBulk(false);
    });
  }
  if (sendButton) {
    sendButton.addEventListener("click", function () {
      processMisionBulk(true);
    });
  }
});
