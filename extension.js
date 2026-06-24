const vscode = require("vscode")

const devLogLineRegex =
  /(?:\/\/|#|--|;|%|!|')\s*Clr:Dev\s*$|\/\*\s*Clr:Dev\s*\*\/\s*$|<!--\s*Clr:Dev\s*-->\s*$|\(\*\s*Clr:Dev\s*\*\)\s*$|\{\-\s*Clr:Dev\s*\-\}\s*$|\{\s*Clr:Dev\s*\}\s*$|--\[\[\s*Clr:Dev\s*\]\]\s*$|#\|\s*Clr:Dev\s*\|#\s*$|^\s*(?:REM|::)\s+Clr:Dev\s*$/i

function activate(context) {
  const devLogDecorationType = vscode.window.createTextEditorDecorationType({
    backgroundColor: "rgba(0, 150, 255, 0.2)",
    isWholeLine: true,
    overviewRulerColor: "rgba(0, 150, 255, 0.8)",
    overviewRulerLane: vscode.OverviewRulerLane.Right,
  })

  function updateDecorations(editor) {
    if (!editor) return

    const text = editor.document.getText()
    const decorations = []
    const lines = text.split(/\r?\n/)

    for (let i = 0; i < lines.length; i++) {
      if (devLogLineRegex.test(lines[i])) {
        const range = new vscode.Range(
          new vscode.Position(i, 0),
          new vscode.Position(i, lines[i].length),
        )
        decorations.push(range)
      }
    }
    editor.setDecorations(devLogDecorationType, decorations)
  }

  vscode.window.onDidChangeActiveTextEditor(
    (editor) => {
      updateDecorations(editor)
    },
    null,
    context.subscriptions,
  )

  vscode.workspace.onDidChangeTextDocument(
    (event) => {
      if (
        vscode.window.activeTextEditor &&
        event.document === vscode.window.activeTextEditor.document
      ) {
        updateDecorations(vscode.window.activeTextEditor)
      }
    },
    null,
    context.subscriptions,
  )

  if (vscode.window.activeTextEditor) {
    updateDecorations(vscode.window.activeTextEditor)
  }

  let disposable = vscode.commands.registerCommand(
    "log-cleaner.cleanLogs",
    async () => {
      vscode.window.showInformationMessage(
        "Scanning project for developer logs...",
      )

      const uris = await vscode.workspace.findFiles(
        "**/*.*",
        "**/{node_modules,.git,dist,build,.next,out}/**",
      )

      let totalRemoved = 0
      const edit = new vscode.WorkspaceEdit()

      for (const uri of uris) {
        try {
          const rawBuffer = await vscode.workspace.fs.readFile(uri)
          const rawText = new TextDecoder().decode(rawBuffer)

          if (!rawText.toLowerCase().includes("clr:dev")) {
            continue
          }

          const document = await vscode.workspace.openTextDocument(uri)
          const text = document.getText()
          const lines = text.split(/\r?\n/)

          let fileModified = false
          for (let i = lines.length - 1; i >= 0; i--) {
            if (devLogLineRegex.test(lines[i])) {
              const startPos = new vscode.Position(i, 0)
              let endPos
              if (i < lines.length - 1) {
                endPos = new vscode.Position(i + 1, 0)
              } else {
                endPos = new vscode.Position(i, lines[i].length)
              }

              const range = new vscode.Range(startPos, endPos)
              edit.delete(uri, range)
              fileModified = true
              totalRemoved++
            }
          }
        } catch (error) {
          console.error(`Failed to read file ${uri.fsPath}`, error)
        }
      }

      if (totalRemoved > 0) {
        await vscode.workspace.applyEdit(edit)
        await vscode.workspace.saveAll(false)
        vscode.window.showInformationMessage(
          `Successfully removed ${totalRemoved} developer log(s)!`,
        )
      } else {
        vscode.window.showInformationMessage("No developer logs found.")
      }
    },
  )

  context.subscriptions.push(disposable)

  const statusBarButton = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100,
  )
  statusBarButton.command = "log-cleaner.cleanLogs"
  statusBarButton.text = "$(trash) Clean Dev Logs"
  statusBarButton.tooltip =
    "Click to scan project and remove all lines marked Clr:Dev"
  statusBarButton.show()

  context.subscriptions.push(statusBarButton)
}

function deactivate() {}

module.exports = {
  activate,
  deactivate,
}
