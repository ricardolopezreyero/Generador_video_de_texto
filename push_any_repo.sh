#!/usr/bin/env bash

set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Uso:"
  echo "  ./push_any_repo.sh <repo-url> [mensaje-del-commit]"
  echo
  echo "Ejemplo:"
  echo "  ./push_any_repo.sh https://github.com/usuario/repositorio.git \"Actualiza generador\""
  exit 1
fi

REPO_URL="$1"
BRANCH="main"
COMMIT_MESSAGE="${2:-Update project}"

if ! command -v git >/dev/null 2>&1; then
  echo "Git no esta instalado en este sistema."
  exit 1
fi

if [ ! -d ".git" ]; then
  echo "Inicializando repositorio git..."
  git init -b "$BRANCH"
fi

CURRENT_REMOTE_URL="$(git remote get-url origin 2>/dev/null || true)"

if [ -z "$CURRENT_REMOTE_URL" ]; then
  echo "Agregando remoto origin..."
  git remote add origin "$REPO_URL"
elif [ "$CURRENT_REMOTE_URL" != "$REPO_URL" ]; then
  echo "Actualizando remoto origin..."
  git remote set-url origin "$REPO_URL"
fi

CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")"

if [ "$CURRENT_BRANCH" != "$BRANCH" ]; then
  if git show-ref --verify --quiet "refs/heads/$BRANCH"; then
    git checkout "$BRANCH"
  else
    git checkout -b "$BRANCH"
  fi
fi

echo "Agregando archivos..."
git add .

if ! git diff --cached --quiet; then
  echo "Creando commit..."
  git commit -m "$COMMIT_MESSAGE"
else
  echo "No hay cambios nuevos para commit."
fi

REMOTE_MAIN_EXISTS="$(
  git ls-remote --heads origin "$BRANCH" 2>/dev/null || true
)"

if [ -n "$REMOTE_MAIN_EXISTS" ]; then
  echo "El remoto ya tiene historial en $BRANCH. Integrando cambios remotos..."
  git pull origin "$BRANCH" --allow-unrelated-histories --no-rebase --no-edit || {
    echo
    echo "Hubo un conflicto al hacer merge."
    echo "Resuelvelo, luego ejecuta:"
    echo "  git add ."
    echo "  git commit --no-edit"
    echo "  git push -u origin $BRANCH"
    exit 1
  }
fi

echo "Empujando a GitHub..."
git push -u origin "$BRANCH"

echo "Listo. Proyecto enviado a $REPO_URL"
