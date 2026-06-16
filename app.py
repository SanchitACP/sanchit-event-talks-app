import time
from flask import Flask, render_template, jsonify, request
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup

app = Flask(__name__)

# Simple in-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_TTL = 300  # Cache for 5 minutes

def parse_individual_updates(html_content, date_str, parent_link):
    if not html_content:
        return []
    
    soup = BeautifulSoup(html_content, 'html.parser')
    updates = []
    
    current_type = None
    current_content_parts = []
    
    for child in soup.children:
        # Check if the node is an HTML element (tag) and is a heading
        name = getattr(child, 'name', None)
        if name in ['h3', 'h4', 'h2']:
            # Save the accumulated content under the previous heading type if any
            if current_type and current_content_parts:
                description_html = "".join(str(c) for c in current_content_parts).strip()
                description_text = BeautifulSoup(description_html, 'html.parser').get_text().strip()
                updates.append({
                    'date': date_str,
                    'type': current_type,
                    'html': description_html,
                    'text': description_text,
                    'link': parent_link
                })
                current_content_parts = []
            
            current_type = child.get_text().strip()
        else:
            if current_type:
                current_content_parts.append(child)
            else:
                # If there's content before any h3, treat it as part of an 'Update' block
                if str(child).strip():
                    current_type = "Update"
                    current_content_parts.append(child)
                
    # Append the last section
    if current_type and current_content_parts:
        description_html = "".join(str(c) for c in current_content_parts).strip()
        description_text = BeautifulSoup(description_html, 'html.parser').get_text().strip()
        updates.append({
            'date': date_str,
            'type': current_type,
            'html': description_html,
            'text': description_text,
            'link': parent_link
        })
        
    # Fallback if no sections were parsed but content is not empty
    if not updates and html_content.strip():
        description_text = BeautifulSoup(html_content, 'html.parser').get_text().strip()
        updates.append({
            'date': date_str,
            'type': 'Update',
            'html': html_content,
            'text': description_text,
            'link': parent_link
        })
        
    return updates

def fetch_feed():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
    }
    response = requests.get(url, headers=headers)
    if response.status_code != 200:
        raise Exception(f"Failed to fetch feed: HTTP {response.status_code}")
    
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry in root.findall('atom:entry', ns):
        title_el = entry.find('atom:title', ns)
        link_el = entry.find('atom:link', ns)
        content_el = entry.find('atom:content', ns)
        
        date_str = title_el.text if title_el is not None else "Unknown Date"
        
        link_href = ""
        if link_el is not None:
            link_href = link_el.attrib.get('href', '')
            
        content_html = content_el.text if content_el is not None else ""
        
        updates = parse_individual_updates(content_html, date_str, link_href)
        entries.extend(updates)
        
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    if force_refresh or not cache["data"] or (now - cache["last_fetched"]) > CACHE_TTL:
        try:
            releases = fetch_feed()
            cache["data"] = releases
            cache["last_fetched"] = now
            return jsonify({
                "status": "success",
                "source": "live",
                "timestamp": now,
                "data": releases
            })
        except Exception as e:
            if cache["data"]:
                return jsonify({
                    "status": "warning",
                    "message": f"Could not refresh feed: {str(e)}. Showing cached data.",
                    "source": "cache",
                    "timestamp": cache["last_fetched"],
                    "data": cache["data"]
                })
            else:
                return jsonify({
                    "status": "error",
                    "message": str(e)
                }), 500
    else:
        return jsonify({
            "status": "success",
            "source": "cache",
            "timestamp": cache["last_fetched"],
            "data": cache["data"]
        })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
