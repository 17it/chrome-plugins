const bookmarkList = document.getElementById('bookmark-list');
const searchInput = document.getElementById('search');

let allGroups = [];

function getFaviconUrl(url) {
  try {
    const u = new URL(url);
    return `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=64`;
  } catch {
    return '';
  }
}

function buildTree(flatGroups) {
  const root = { children: [] };
  const stack = [{ node: root, depth: -1 }];

  for (const group of flatGroups) {
    const treeNode = { ...group, children: [] };
    while (stack.length > 1 && stack[stack.length - 1].depth >= group.depth) {
      stack.pop();
    }
    stack[stack.length - 1].node.children.push(treeNode);
    stack.push({ node: treeNode, depth: group.depth });
  }
  return root.children;
}

function renderTree(treeNodes, container) {
  for (const node of treeNodes) {
    const section = document.createElement('div');
    section.className = 'section';
    section.dataset.depth = node.depth || 0;

    const hasChildren = node.children && node.children.length > 0;
    const hasItems = node.items && node.items.length > 0;

    const header = document.createElement('div');
    header.className = 'section-header';

    if (hasChildren || hasItems) {
      const arrow = document.createElement('span');
      arrow.className = 'section-arrow';
      arrow.textContent = '▼';
      header.appendChild(arrow);
    }

    const title = document.createElement('span');
    title.className = 'section-title';
    title.textContent = node.title;
    header.appendChild(title);

    if (hasChildren || hasItems) {
      header.addEventListener('click', () => {
        section.classList.toggle('collapsed');
      });
      header.style.cursor = 'pointer';
    }

    section.appendChild(header);

    const content = document.createElement('div');
    content.className = 'section-content';

    if (hasItems) {
      const grid = document.createElement('div');
      grid.className = 'card-grid';

      node.items.forEach(item => {
        const card = document.createElement('a');
        card.className = 'card';
        card.href = item.url;
        card.title = item.title + '\n' + item.url;
        card.target = '_blank';

        const icon = document.createElement('img');
        icon.className = 'card-icon';
        icon.src = getFaviconUrl(item.url);
        icon.alt = '';
        icon.onerror = () => {
          icon.src = 'data:image/svg+xml,' + encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="%234a90d9"/><text x="50" y="68" font-size="50" text-anchor="middle" fill="white" font-family="sans-serif">' +
            (item.title ? item.title[0].toUpperCase() : '?') +
            '</text></svg>'
          );
        };

        const name = document.createElement('div');
        name.className = 'card-name';
        name.textContent = item.title || new URL(item.url).hostname;

        card.appendChild(icon);
        card.appendChild(name);
        grid.appendChild(card);
      });

      content.appendChild(grid);
    }

    if (hasChildren) {
      renderTree(node.children, content);
    }

    section.appendChild(content);
    container.appendChild(section);
  }
}

function renderGroups(groups) {
  bookmarkList.innerHTML = '';
  const tree = buildTree(groups);
  renderTree(tree, bookmarkList);
}

function collectBookmarks(bookmarkTree, groups, depth = 0) {
  for (const node of bookmarkTree) {
    if (node.url) {
      const group = groups[groups.length - 1];
      if (group) {
        group.items.push({ title: node.title, url: node.url });
      }
    } else if (node.children) {
      groups.push({ title: node.title || '未分类', items: [], depth });
      collectBookmarks(node.children, groups, depth + 1);
      if (groups[groups.length - 1].items.length === 0) {
        groups.pop();
      }
    }
  }
}

function filterGroups(query) {
  if (!query) return allGroups;
  const q = query.toLowerCase();
  return allGroups
    .map(group => ({
      title: group.title,
      depth: group.depth,
      items: group.items.filter(
        item =>
          item.title.toLowerCase().includes(q) ||
          item.url.toLowerCase().includes(q)
      )
    }))
    .filter(group => group.items.length > 0);
}

chrome.bookmarks.getTree(tree => {
  allGroups = [];
  if (tree[0] && tree[0].children) {
    for (const child of tree[0].children) {
      if (child.children) {
        collectBookmarks(child.children, allGroups);
      }
    }
  }
  renderGroups(allGroups);
});

searchInput.addEventListener('input', () => {
  renderGroups(filterGroups(searchInput.value.trim()));
});
