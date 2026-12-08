const NAME_PART_GAP = '...';

function maskFullName(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) {
    return '';
  }

  return parts
    .map((part) => `${part.charAt(0).toUpperCase()}${NAME_PART_GAP}`)
    .join(' ');
}

module.exports = {
  maskFullName,
};
