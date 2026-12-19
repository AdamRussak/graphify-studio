var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// ../../node_modules/graphology-utils/is-graph.js
var require_is_graph = __commonJS({
  "../../node_modules/graphology-utils/is-graph.js"(exports, module) {
    module.exports = function isGraph(value) {
      return value !== null && typeof value === "object" && typeof value.addUndirectedEdgeWithKey === "function" && typeof value.dropNode === "function" && typeof value.multi === "boolean";
    };
  }
});

// ../../node_modules/graphology-utils/getters.js
var require_getters = __commonJS({
  "../../node_modules/graphology-utils/getters.js"(exports) {
    function coerceWeight(value) {
      if (typeof value !== "number" || isNaN(value)) return 1;
      return value;
    }
    function createNodeValueGetter(nameOrFunction, defaultValue) {
      var getter = {};
      var coerceToDefault = function(v) {
        if (typeof v === "undefined") return defaultValue;
        return v;
      };
      if (typeof defaultValue === "function") coerceToDefault = defaultValue;
      var get = function(attributes) {
        return coerceToDefault(attributes[nameOrFunction]);
      };
      var returnDefault = function() {
        return coerceToDefault(void 0);
      };
      if (typeof nameOrFunction === "string") {
        getter.fromAttributes = get;
        getter.fromGraph = function(graph, node) {
          return get(graph.getNodeAttributes(node));
        };
        getter.fromEntry = function(node, attributes) {
          return get(attributes);
        };
      } else if (typeof nameOrFunction === "function") {
        getter.fromAttributes = function() {
          throw new Error(
            "graphology-utils/getters/createNodeValueGetter: irrelevant usage."
          );
        };
        getter.fromGraph = function(graph, node) {
          return coerceToDefault(
            nameOrFunction(node, graph.getNodeAttributes(node))
          );
        };
        getter.fromEntry = function(node, attributes) {
          return coerceToDefault(nameOrFunction(node, attributes));
        };
      } else {
        getter.fromAttributes = returnDefault;
        getter.fromGraph = returnDefault;
        getter.fromEntry = returnDefault;
      }
      return getter;
    }
    function createEdgeValueGetter(nameOrFunction, defaultValue) {
      var getter = {};
      var coerceToDefault = function(v) {
        if (typeof v === "undefined") return defaultValue;
        return v;
      };
      if (typeof defaultValue === "function") coerceToDefault = defaultValue;
      var get = function(attributes) {
        return coerceToDefault(attributes[nameOrFunction]);
      };
      var returnDefault = function() {
        return coerceToDefault(void 0);
      };
      if (typeof nameOrFunction === "string") {
        getter.fromAttributes = get;
        getter.fromGraph = function(graph, edge) {
          return get(graph.getEdgeAttributes(edge));
        };
        getter.fromEntry = function(edge, attributes) {
          return get(attributes);
        };
        getter.fromPartialEntry = getter.fromEntry;
        getter.fromMinimalEntry = getter.fromEntry;
      } else if (typeof nameOrFunction === "function") {
        getter.fromAttributes = function() {
          throw new Error(
            "graphology-utils/getters/createEdgeValueGetter: irrelevant usage."
          );
        };
        getter.fromGraph = function(graph, edge) {
          var extremities = graph.extremities(edge);
          return coerceToDefault(
            nameOrFunction(
              edge,
              graph.getEdgeAttributes(edge),
              extremities[0],
              extremities[1],
              graph.getNodeAttributes(extremities[0]),
              graph.getNodeAttributes(extremities[1]),
              graph.isUndirected(edge)
            )
          );
        };
        getter.fromEntry = function(e, a, s, t, sa, ta, u) {
          return coerceToDefault(nameOrFunction(e, a, s, t, sa, ta, u));
        };
        getter.fromPartialEntry = function(e, a, s, t) {
          return coerceToDefault(nameOrFunction(e, a, s, t));
        };
        getter.fromMinimalEntry = function(e, a) {
          return coerceToDefault(nameOrFunction(e, a));
        };
      } else {
        getter.fromAttributes = returnDefault;
        getter.fromGraph = returnDefault;
        getter.fromEntry = returnDefault;
        getter.fromMinimalEntry = returnDefault;
      }
      return getter;
    }
    exports.createNodeValueGetter = createNodeValueGetter;
    exports.createEdgeValueGetter = createEdgeValueGetter;
    exports.createEdgeWeightGetter = function(name) {
      return createEdgeValueGetter(name, coerceWeight);
    };
  }
});

// ../../node_modules/graphology-layout-forceatlas2/iterate.js
var require_iterate = __commonJS({
  "../../node_modules/graphology-layout-forceatlas2/iterate.js"(exports, module) {
    var NODE_X = 0;
    var NODE_Y = 1;
    var NODE_DX = 2;
    var NODE_DY = 3;
    var NODE_OLD_DX = 4;
    var NODE_OLD_DY = 5;
    var NODE_MASS = 6;
    var NODE_CONVERGENCE = 7;
    var NODE_SIZE = 8;
    var NODE_FIXED = 9;
    var EDGE_SOURCE = 0;
    var EDGE_TARGET = 1;
    var EDGE_WEIGHT = 2;
    var REGION_NODE = 0;
    var REGION_CENTER_X = 1;
    var REGION_CENTER_Y = 2;
    var REGION_SIZE = 3;
    var REGION_NEXT_SIBLING = 4;
    var REGION_FIRST_CHILD = 5;
    var REGION_MASS = 6;
    var REGION_MASS_CENTER_X = 7;
    var REGION_MASS_CENTER_Y = 8;
    var SUBDIVISION_ATTEMPTS = 3;
    var PPN = 10;
    var PPE = 3;
    var PPR = 9;
    var MAX_FORCE = 10;
    module.exports = function iterate(options, NodeMatrix, EdgeMatrix) {
      var l, r, n, n1, n2, rn, e, w, g, s;
      var order = NodeMatrix.length, size = EdgeMatrix.length;
      var adjustSizes = options.adjustSizes;
      var thetaSquared = options.barnesHutTheta * options.barnesHutTheta;
      var outboundAttCompensation, coefficient, xDist, yDist, ewc, distance, factor;
      var RegionMatrix = [];
      for (n = 0; n < order; n += PPN) {
        NodeMatrix[n + NODE_OLD_DX] = NodeMatrix[n + NODE_DX];
        NodeMatrix[n + NODE_OLD_DY] = NodeMatrix[n + NODE_DY];
        NodeMatrix[n + NODE_DX] = 0;
        NodeMatrix[n + NODE_DY] = 0;
      }
      if (options.outboundAttractionDistribution) {
        outboundAttCompensation = 0;
        for (n = 0; n < order; n += PPN) {
          outboundAttCompensation += NodeMatrix[n + NODE_MASS];
        }
        outboundAttCompensation /= order / PPN;
      }
      if (options.barnesHutOptimize) {
        var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, q, q2, subdivisionAttempts;
        for (n = 0; n < order; n += PPN) {
          minX = Math.min(minX, NodeMatrix[n + NODE_X]);
          maxX = Math.max(maxX, NodeMatrix[n + NODE_X]);
          minY = Math.min(minY, NodeMatrix[n + NODE_Y]);
          maxY = Math.max(maxY, NodeMatrix[n + NODE_Y]);
        }
        var dx = maxX - minX, dy = maxY - minY;
        if (dx > dy) {
          minY -= (dx - dy) / 2;
          maxY = minY + dx;
        } else {
          minX -= (dy - dx) / 2;
          maxX = minX + dy;
        }
        RegionMatrix[0 + REGION_NODE] = -1;
        RegionMatrix[0 + REGION_CENTER_X] = (minX + maxX) / 2;
        RegionMatrix[0 + REGION_CENTER_Y] = (minY + maxY) / 2;
        RegionMatrix[0 + REGION_SIZE] = Math.max(maxX - minX, maxY - minY);
        RegionMatrix[0 + REGION_NEXT_SIBLING] = -1;
        RegionMatrix[0 + REGION_FIRST_CHILD] = -1;
        RegionMatrix[0 + REGION_MASS] = 0;
        RegionMatrix[0 + REGION_MASS_CENTER_X] = 0;
        RegionMatrix[0 + REGION_MASS_CENTER_Y] = 0;
        l = 1;
        for (n = 0; n < order; n += PPN) {
          r = 0;
          subdivisionAttempts = SUBDIVISION_ATTEMPTS;
          while (true) {
            if (RegionMatrix[r + REGION_FIRST_CHILD] >= 0) {
              if (NodeMatrix[n + NODE_X] < RegionMatrix[r + REGION_CENTER_X]) {
                if (NodeMatrix[n + NODE_Y] < RegionMatrix[r + REGION_CENTER_Y]) {
                  q = RegionMatrix[r + REGION_FIRST_CHILD];
                } else {
                  q = RegionMatrix[r + REGION_FIRST_CHILD] + PPR;
                }
              } else {
                if (NodeMatrix[n + NODE_Y] < RegionMatrix[r + REGION_CENTER_Y]) {
                  q = RegionMatrix[r + REGION_FIRST_CHILD] + PPR * 2;
                } else {
                  q = RegionMatrix[r + REGION_FIRST_CHILD] + PPR * 3;
                }
              }
              RegionMatrix[r + REGION_MASS_CENTER_X] = (RegionMatrix[r + REGION_MASS_CENTER_X] * RegionMatrix[r + REGION_MASS] + NodeMatrix[n + NODE_X] * NodeMatrix[n + NODE_MASS]) / (RegionMatrix[r + REGION_MASS] + NodeMatrix[n + NODE_MASS]);
              RegionMatrix[r + REGION_MASS_CENTER_Y] = (RegionMatrix[r + REGION_MASS_CENTER_Y] * RegionMatrix[r + REGION_MASS] + NodeMatrix[n + NODE_Y] * NodeMatrix[n + NODE_MASS]) / (RegionMatrix[r + REGION_MASS] + NodeMatrix[n + NODE_MASS]);
              RegionMatrix[r + REGION_MASS] += NodeMatrix[n + NODE_MASS];
              r = q;
              continue;
            } else {
              if (RegionMatrix[r + REGION_NODE] < 0) {
                RegionMatrix[r + REGION_NODE] = n;
                break;
              } else {
                RegionMatrix[r + REGION_FIRST_CHILD] = l * PPR;
                w = RegionMatrix[r + REGION_SIZE] / 2;
                g = RegionMatrix[r + REGION_FIRST_CHILD];
                RegionMatrix[g + REGION_NODE] = -1;
                RegionMatrix[g + REGION_CENTER_X] = RegionMatrix[r + REGION_CENTER_X] - w;
                RegionMatrix[g + REGION_CENTER_Y] = RegionMatrix[r + REGION_CENTER_Y] - w;
                RegionMatrix[g + REGION_SIZE] = w;
                RegionMatrix[g + REGION_NEXT_SIBLING] = g + PPR;
                RegionMatrix[g + REGION_FIRST_CHILD] = -1;
                RegionMatrix[g + REGION_MASS] = 0;
                RegionMatrix[g + REGION_MASS_CENTER_X] = 0;
                RegionMatrix[g + REGION_MASS_CENTER_Y] = 0;
                g += PPR;
                RegionMatrix[g + REGION_NODE] = -1;
                RegionMatrix[g + REGION_CENTER_X] = RegionMatrix[r + REGION_CENTER_X] - w;
                RegionMatrix[g + REGION_CENTER_Y] = RegionMatrix[r + REGION_CENTER_Y] + w;
                RegionMatrix[g + REGION_SIZE] = w;
                RegionMatrix[g + REGION_NEXT_SIBLING] = g + PPR;
                RegionMatrix[g + REGION_FIRST_CHILD] = -1;
                RegionMatrix[g + REGION_MASS] = 0;
                RegionMatrix[g + REGION_MASS_CENTER_X] = 0;
                RegionMatrix[g + REGION_MASS_CENTER_Y] = 0;
                g += PPR;
                RegionMatrix[g + REGION_NODE] = -1;
                RegionMatrix[g + REGION_CENTER_X] = RegionMatrix[r + REGION_CENTER_X] + w;
                RegionMatrix[g + REGION_CENTER_Y] = RegionMatrix[r + REGION_CENTER_Y] - w;
                RegionMatrix[g + REGION_SIZE] = w;
                RegionMatrix[g + REGION_NEXT_SIBLING] = g + PPR;
                RegionMatrix[g + REGION_FIRST_CHILD] = -1;
                RegionMatrix[g + REGION_MASS] = 0;
                RegionMatrix[g + REGION_MASS_CENTER_X] = 0;
                RegionMatrix[g + REGION_MASS_CENTER_Y] = 0;
                g += PPR;
                RegionMatrix[g + REGION_NODE] = -1;
                RegionMatrix[g + REGION_CENTER_X] = RegionMatrix[r + REGION_CENTER_X] + w;
                RegionMatrix[g + REGION_CENTER_Y] = RegionMatrix[r + REGION_CENTER_Y] + w;
                RegionMatrix[g + REGION_SIZE] = w;
                RegionMatrix[g + REGION_NEXT_SIBLING] = RegionMatrix[r + REGION_NEXT_SIBLING];
                RegionMatrix[g + REGION_FIRST_CHILD] = -1;
                RegionMatrix[g + REGION_MASS] = 0;
                RegionMatrix[g + REGION_MASS_CENTER_X] = 0;
                RegionMatrix[g + REGION_MASS_CENTER_Y] = 0;
                l += 4;
                if (NodeMatrix[RegionMatrix[r + REGION_NODE] + NODE_X] < RegionMatrix[r + REGION_CENTER_X]) {
                  if (NodeMatrix[RegionMatrix[r + REGION_NODE] + NODE_Y] < RegionMatrix[r + REGION_CENTER_Y]) {
                    q = RegionMatrix[r + REGION_FIRST_CHILD];
                  } else {
                    q = RegionMatrix[r + REGION_FIRST_CHILD] + PPR;
                  }
                } else {
                  if (NodeMatrix[RegionMatrix[r + REGION_NODE] + NODE_Y] < RegionMatrix[r + REGION_CENTER_Y]) {
                    q = RegionMatrix[r + REGION_FIRST_CHILD] + PPR * 2;
                  } else {
                    q = RegionMatrix[r + REGION_FIRST_CHILD] + PPR * 3;
                  }
                }
                RegionMatrix[r + REGION_MASS] = NodeMatrix[RegionMatrix[r + REGION_NODE] + NODE_MASS];
                RegionMatrix[r + REGION_MASS_CENTER_X] = NodeMatrix[RegionMatrix[r + REGION_NODE] + NODE_X];
                RegionMatrix[r + REGION_MASS_CENTER_Y] = NodeMatrix[RegionMatrix[r + REGION_NODE] + NODE_Y];
                RegionMatrix[q + REGION_NODE] = RegionMatrix[r + REGION_NODE];
                RegionMatrix[r + REGION_NODE] = -1;
                if (NodeMatrix[n + NODE_X] < RegionMatrix[r + REGION_CENTER_X]) {
                  if (NodeMatrix[n + NODE_Y] < RegionMatrix[r + REGION_CENTER_Y]) {
                    q2 = RegionMatrix[r + REGION_FIRST_CHILD];
                  } else {
                    q2 = RegionMatrix[r + REGION_FIRST_CHILD] + PPR;
                  }
                } else {
                  if (NodeMatrix[n + NODE_Y] < RegionMatrix[r + REGION_CENTER_Y]) {
                    q2 = RegionMatrix[r + REGION_FIRST_CHILD] + PPR * 2;
                  } else {
                    q2 = RegionMatrix[r + REGION_FIRST_CHILD] + PPR * 3;
                  }
                }
                if (q === q2) {
                  if (subdivisionAttempts--) {
                    r = q;
                    continue;
                  } else {
                    subdivisionAttempts = SUBDIVISION_ATTEMPTS;
                    break;
                  }
                }
                RegionMatrix[q2 + REGION_NODE] = n;
                break;
              }
            }
          }
        }
      }
      if (options.barnesHutOptimize) {
        coefficient = options.scalingRatio;
        for (n = 0; n < order; n += PPN) {
          r = 0;
          while (true) {
            if (RegionMatrix[r + REGION_FIRST_CHILD] >= 0) {
              distance = Math.pow(
                NodeMatrix[n + NODE_X] - RegionMatrix[r + REGION_MASS_CENTER_X],
                2
              ) + Math.pow(
                NodeMatrix[n + NODE_Y] - RegionMatrix[r + REGION_MASS_CENTER_Y],
                2
              );
              s = RegionMatrix[r + REGION_SIZE];
              if (4 * s * s / distance < thetaSquared) {
                xDist = NodeMatrix[n + NODE_X] - RegionMatrix[r + REGION_MASS_CENTER_X];
                yDist = NodeMatrix[n + NODE_Y] - RegionMatrix[r + REGION_MASS_CENTER_Y];
                if (adjustSizes === true) {
                  if (distance > 0) {
                    factor = coefficient * NodeMatrix[n + NODE_MASS] * RegionMatrix[r + REGION_MASS] / distance;
                    NodeMatrix[n + NODE_DX] += xDist * factor;
                    NodeMatrix[n + NODE_DY] += yDist * factor;
                  } else if (distance < 0) {
                    factor = -coefficient * NodeMatrix[n + NODE_MASS] * RegionMatrix[r + REGION_MASS] / Math.sqrt(distance);
                    NodeMatrix[n + NODE_DX] += xDist * factor;
                    NodeMatrix[n + NODE_DY] += yDist * factor;
                  }
                } else {
                  if (distance > 0) {
                    factor = coefficient * NodeMatrix[n + NODE_MASS] * RegionMatrix[r + REGION_MASS] / distance;
                    NodeMatrix[n + NODE_DX] += xDist * factor;
                    NodeMatrix[n + NODE_DY] += yDist * factor;
                  }
                }
                r = RegionMatrix[r + REGION_NEXT_SIBLING];
                if (r < 0) break;
                continue;
              } else {
                r = RegionMatrix[r + REGION_FIRST_CHILD];
                continue;
              }
            } else {
              rn = RegionMatrix[r + REGION_NODE];
              if (rn >= 0 && rn !== n) {
                xDist = NodeMatrix[n + NODE_X] - NodeMatrix[rn + NODE_X];
                yDist = NodeMatrix[n + NODE_Y] - NodeMatrix[rn + NODE_Y];
                distance = xDist * xDist + yDist * yDist;
                if (adjustSizes === true) {
                  if (distance > 0) {
                    factor = coefficient * NodeMatrix[n + NODE_MASS] * NodeMatrix[rn + NODE_MASS] / distance;
                    NodeMatrix[n + NODE_DX] += xDist * factor;
                    NodeMatrix[n + NODE_DY] += yDist * factor;
                  } else if (distance < 0) {
                    factor = -coefficient * NodeMatrix[n + NODE_MASS] * NodeMatrix[rn + NODE_MASS] / Math.sqrt(distance);
                    NodeMatrix[n + NODE_DX] += xDist * factor;
                    NodeMatrix[n + NODE_DY] += yDist * factor;
                  }
                } else {
                  if (distance > 0) {
                    factor = coefficient * NodeMatrix[n + NODE_MASS] * NodeMatrix[rn + NODE_MASS] / distance;
                    NodeMatrix[n + NODE_DX] += xDist * factor;
                    NodeMatrix[n + NODE_DY] += yDist * factor;
                  }
                }
              }
              r = RegionMatrix[r + REGION_NEXT_SIBLING];
              if (r < 0) break;
              continue;
            }
          }
        }
      } else {
        coefficient = options.scalingRatio;
        for (n1 = 0; n1 < order; n1 += PPN) {
          for (n2 = 0; n2 < n1; n2 += PPN) {
            xDist = NodeMatrix[n1 + NODE_X] - NodeMatrix[n2 + NODE_X];
            yDist = NodeMatrix[n1 + NODE_Y] - NodeMatrix[n2 + NODE_Y];
            if (adjustSizes === true) {
              distance = Math.sqrt(xDist * xDist + yDist * yDist) - NodeMatrix[n1 + NODE_SIZE] - NodeMatrix[n2 + NODE_SIZE];
              if (distance > 0) {
                factor = coefficient * NodeMatrix[n1 + NODE_MASS] * NodeMatrix[n2 + NODE_MASS] / distance / distance;
                NodeMatrix[n1 + NODE_DX] += xDist * factor;
                NodeMatrix[n1 + NODE_DY] += yDist * factor;
                NodeMatrix[n2 + NODE_DX] -= xDist * factor;
                NodeMatrix[n2 + NODE_DY] -= yDist * factor;
              } else if (distance < 0) {
                factor = 100 * coefficient * NodeMatrix[n1 + NODE_MASS] * NodeMatrix[n2 + NODE_MASS];
                NodeMatrix[n1 + NODE_DX] += xDist * factor;
                NodeMatrix[n1 + NODE_DY] += yDist * factor;
                NodeMatrix[n2 + NODE_DX] -= xDist * factor;
                NodeMatrix[n2 + NODE_DY] -= yDist * factor;
              }
            } else {
              distance = Math.sqrt(xDist * xDist + yDist * yDist);
              if (distance > 0) {
                factor = coefficient * NodeMatrix[n1 + NODE_MASS] * NodeMatrix[n2 + NODE_MASS] / distance / distance;
                NodeMatrix[n1 + NODE_DX] += xDist * factor;
                NodeMatrix[n1 + NODE_DY] += yDist * factor;
                NodeMatrix[n2 + NODE_DX] -= xDist * factor;
                NodeMatrix[n2 + NODE_DY] -= yDist * factor;
              }
            }
          }
        }
      }
      g = options.gravity / options.scalingRatio;
      coefficient = options.scalingRatio;
      for (n = 0; n < order; n += PPN) {
        factor = 0;
        xDist = NodeMatrix[n + NODE_X];
        yDist = NodeMatrix[n + NODE_Y];
        distance = Math.sqrt(Math.pow(xDist, 2) + Math.pow(yDist, 2));
        if (options.strongGravityMode) {
          if (distance > 0) factor = coefficient * NodeMatrix[n + NODE_MASS] * g;
        } else {
          if (distance > 0)
            factor = coefficient * NodeMatrix[n + NODE_MASS] * g / distance;
        }
        NodeMatrix[n + NODE_DX] -= xDist * factor;
        NodeMatrix[n + NODE_DY] -= yDist * factor;
      }
      coefficient = 1 * (options.outboundAttractionDistribution ? outboundAttCompensation : 1);
      for (e = 0; e < size; e += PPE) {
        n1 = EdgeMatrix[e + EDGE_SOURCE];
        n2 = EdgeMatrix[e + EDGE_TARGET];
        w = EdgeMatrix[e + EDGE_WEIGHT];
        ewc = Math.pow(w, options.edgeWeightInfluence);
        xDist = NodeMatrix[n1 + NODE_X] - NodeMatrix[n2 + NODE_X];
        yDist = NodeMatrix[n1 + NODE_Y] - NodeMatrix[n2 + NODE_Y];
        if (adjustSizes === true) {
          distance = Math.sqrt(xDist * xDist + yDist * yDist) - NodeMatrix[n1 + NODE_SIZE] - NodeMatrix[n2 + NODE_SIZE];
          if (options.linLogMode) {
            if (options.outboundAttractionDistribution) {
              if (distance > 0) {
                factor = -coefficient * ewc * Math.log(1 + distance) / distance / NodeMatrix[n1 + NODE_MASS];
              }
            } else {
              if (distance > 0) {
                factor = -coefficient * ewc * Math.log(1 + distance) / distance;
              }
            }
          } else {
            if (options.outboundAttractionDistribution) {
              if (distance > 0) {
                factor = -coefficient * ewc / NodeMatrix[n1 + NODE_MASS];
              }
            } else {
              if (distance > 0) {
                factor = -coefficient * ewc;
              }
            }
          }
        } else {
          distance = Math.sqrt(Math.pow(xDist, 2) + Math.pow(yDist, 2));
          if (options.linLogMode) {
            if (options.outboundAttractionDistribution) {
              if (distance > 0) {
                factor = -coefficient * ewc * Math.log(1 + distance) / distance / NodeMatrix[n1 + NODE_MASS];
              }
            } else {
              if (distance > 0)
                factor = -coefficient * ewc * Math.log(1 + distance) / distance;
            }
          } else {
            if (options.outboundAttractionDistribution) {
              distance = 1;
              factor = -coefficient * ewc / NodeMatrix[n1 + NODE_MASS];
            } else {
              distance = 1;
              factor = -coefficient * ewc;
            }
          }
        }
        if (distance > 0) {
          NodeMatrix[n1 + NODE_DX] += xDist * factor;
          NodeMatrix[n1 + NODE_DY] += yDist * factor;
          NodeMatrix[n2 + NODE_DX] -= xDist * factor;
          NodeMatrix[n2 + NODE_DY] -= yDist * factor;
        }
      }
      var force, swinging, traction, nodespeed, newX, newY;
      if (adjustSizes === true) {
        for (n = 0; n < order; n += PPN) {
          if (NodeMatrix[n + NODE_FIXED] !== 1) {
            force = Math.sqrt(
              Math.pow(NodeMatrix[n + NODE_DX], 2) + Math.pow(NodeMatrix[n + NODE_DY], 2)
            );
            if (force > MAX_FORCE) {
              NodeMatrix[n + NODE_DX] = NodeMatrix[n + NODE_DX] * MAX_FORCE / force;
              NodeMatrix[n + NODE_DY] = NodeMatrix[n + NODE_DY] * MAX_FORCE / force;
            }
            swinging = NodeMatrix[n + NODE_MASS] * Math.sqrt(
              (NodeMatrix[n + NODE_OLD_DX] - NodeMatrix[n + NODE_DX]) * (NodeMatrix[n + NODE_OLD_DX] - NodeMatrix[n + NODE_DX]) + (NodeMatrix[n + NODE_OLD_DY] - NodeMatrix[n + NODE_DY]) * (NodeMatrix[n + NODE_OLD_DY] - NodeMatrix[n + NODE_DY])
            );
            traction = Math.sqrt(
              (NodeMatrix[n + NODE_OLD_DX] + NodeMatrix[n + NODE_DX]) * (NodeMatrix[n + NODE_OLD_DX] + NodeMatrix[n + NODE_DX]) + (NodeMatrix[n + NODE_OLD_DY] + NodeMatrix[n + NODE_DY]) * (NodeMatrix[n + NODE_OLD_DY] + NodeMatrix[n + NODE_DY])
            ) / 2;
            nodespeed = 0.1 * Math.log(1 + traction) / (1 + Math.sqrt(swinging));
            newX = NodeMatrix[n + NODE_X] + NodeMatrix[n + NODE_DX] * (nodespeed / options.slowDown);
            NodeMatrix[n + NODE_X] = newX;
            newY = NodeMatrix[n + NODE_Y] + NodeMatrix[n + NODE_DY] * (nodespeed / options.slowDown);
            NodeMatrix[n + NODE_Y] = newY;
          }
        }
      } else {
        for (n = 0; n < order; n += PPN) {
          if (NodeMatrix[n + NODE_FIXED] !== 1) {
            swinging = NodeMatrix[n + NODE_MASS] * Math.sqrt(
              (NodeMatrix[n + NODE_OLD_DX] - NodeMatrix[n + NODE_DX]) * (NodeMatrix[n + NODE_OLD_DX] - NodeMatrix[n + NODE_DX]) + (NodeMatrix[n + NODE_OLD_DY] - NodeMatrix[n + NODE_DY]) * (NodeMatrix[n + NODE_OLD_DY] - NodeMatrix[n + NODE_DY])
            );
            traction = Math.sqrt(
              (NodeMatrix[n + NODE_OLD_DX] + NodeMatrix[n + NODE_DX]) * (NodeMatrix[n + NODE_OLD_DX] + NodeMatrix[n + NODE_DX]) + (NodeMatrix[n + NODE_OLD_DY] + NodeMatrix[n + NODE_DY]) * (NodeMatrix[n + NODE_OLD_DY] + NodeMatrix[n + NODE_DY])
            ) / 2;
            nodespeed = NodeMatrix[n + NODE_CONVERGENCE] * Math.log(1 + traction) / (1 + Math.sqrt(swinging));
            NodeMatrix[n + NODE_CONVERGENCE] = Math.min(
              1,
              Math.sqrt(
                nodespeed * (Math.pow(NodeMatrix[n + NODE_DX], 2) + Math.pow(NodeMatrix[n + NODE_DY], 2)) / (1 + Math.sqrt(swinging))
              )
            );
            newX = NodeMatrix[n + NODE_X] + NodeMatrix[n + NODE_DX] * (nodespeed / options.slowDown);
            NodeMatrix[n + NODE_X] = newX;
            newY = NodeMatrix[n + NODE_Y] + NodeMatrix[n + NODE_DY] * (nodespeed / options.slowDown);
            NodeMatrix[n + NODE_Y] = newY;
          }
        }
      }
      return {};
    };
  }
});

// ../../node_modules/graphology-layout-forceatlas2/helpers.js
var require_helpers = __commonJS({
  "../../node_modules/graphology-layout-forceatlas2/helpers.js"(exports) {
    var PPN = 10;
    var PPE = 3;
    exports.assign = function(target) {
      target = target || {};
      var objects = Array.prototype.slice.call(arguments).slice(1), i, k, l;
      for (i = 0, l = objects.length; i < l; i++) {
        if (!objects[i]) continue;
        for (k in objects[i]) target[k] = objects[i][k];
      }
      return target;
    };
    exports.validateSettings = function(settings) {
      if ("linLogMode" in settings && typeof settings.linLogMode !== "boolean")
        return { message: "the `linLogMode` setting should be a boolean." };
      if ("outboundAttractionDistribution" in settings && typeof settings.outboundAttractionDistribution !== "boolean")
        return {
          message: "the `outboundAttractionDistribution` setting should be a boolean."
        };
      if ("adjustSizes" in settings && typeof settings.adjustSizes !== "boolean")
        return { message: "the `adjustSizes` setting should be a boolean." };
      if ("edgeWeightInfluence" in settings && typeof settings.edgeWeightInfluence !== "number")
        return {
          message: "the `edgeWeightInfluence` setting should be a number."
        };
      if ("scalingRatio" in settings && !(typeof settings.scalingRatio === "number" && settings.scalingRatio >= 0))
        return { message: "the `scalingRatio` setting should be a number >= 0." };
      if ("strongGravityMode" in settings && typeof settings.strongGravityMode !== "boolean")
        return { message: "the `strongGravityMode` setting should be a boolean." };
      if ("gravity" in settings && !(typeof settings.gravity === "number" && settings.gravity >= 0))
        return { message: "the `gravity` setting should be a number >= 0." };
      if ("slowDown" in settings && !(typeof settings.slowDown === "number" || settings.slowDown >= 0))
        return { message: "the `slowDown` setting should be a number >= 0." };
      if ("barnesHutOptimize" in settings && typeof settings.barnesHutOptimize !== "boolean")
        return { message: "the `barnesHutOptimize` setting should be a boolean." };
      if ("barnesHutTheta" in settings && !(typeof settings.barnesHutTheta === "number" && settings.barnesHutTheta >= 0))
        return { message: "the `barnesHutTheta` setting should be a number >= 0." };
      return null;
    };
    exports.graphToByteArrays = function(graph, getEdgeWeight) {
      var order = graph.order;
      var size = graph.size;
      var index = {};
      var j;
      var NodeMatrix = new Float32Array(order * PPN);
      var EdgeMatrix = new Float32Array(size * PPE);
      j = 0;
      graph.forEachNode(function(node, attr) {
        index[node] = j;
        NodeMatrix[j] = attr.x;
        NodeMatrix[j + 1] = attr.y;
        NodeMatrix[j + 2] = 0;
        NodeMatrix[j + 3] = 0;
        NodeMatrix[j + 4] = 0;
        NodeMatrix[j + 5] = 0;
        NodeMatrix[j + 6] = 1;
        NodeMatrix[j + 7] = 1;
        NodeMatrix[j + 8] = attr.size || 1;
        NodeMatrix[j + 9] = attr.fixed ? 1 : 0;
        j += PPN;
      });
      j = 0;
      graph.forEachEdge(function(edge, attr, source, target, sa, ta, u) {
        var sj = index[source];
        var tj = index[target];
        var weight = getEdgeWeight(edge, attr, source, target, sa, ta, u);
        NodeMatrix[sj + 6] += weight;
        NodeMatrix[tj + 6] += weight;
        EdgeMatrix[j] = sj;
        EdgeMatrix[j + 1] = tj;
        EdgeMatrix[j + 2] = weight;
        j += PPE;
      });
      return {
        nodes: NodeMatrix,
        edges: EdgeMatrix
      };
    };
    exports.assignLayoutChanges = function(graph, NodeMatrix, outputReducer) {
      var i = 0;
      graph.updateEachNodeAttributes(function(node, attr) {
        attr.x = NodeMatrix[i];
        attr.y = NodeMatrix[i + 1];
        i += PPN;
        return outputReducer ? outputReducer(node, attr) : attr;
      });
    };
    exports.readGraphPositions = function(graph, NodeMatrix) {
      var i = 0;
      graph.forEachNode(function(node, attr) {
        NodeMatrix[i] = attr.x;
        NodeMatrix[i + 1] = attr.y;
        i += PPN;
      });
    };
    exports.collectLayoutChanges = function(graph, NodeMatrix, outputReducer) {
      var nodes = graph.nodes(), positions = {};
      for (var i = 0, j = 0, l = NodeMatrix.length; i < l; i += PPN) {
        if (outputReducer) {
          var newAttr = Object.assign({}, graph.getNodeAttributes(nodes[j]));
          newAttr.x = NodeMatrix[i];
          newAttr.y = NodeMatrix[i + 1];
          newAttr = outputReducer(nodes[j], newAttr);
          positions[nodes[j]] = {
            x: newAttr.x,
            y: newAttr.y
          };
        } else {
          positions[nodes[j]] = {
            x: NodeMatrix[i],
            y: NodeMatrix[i + 1]
          };
        }
        j++;
      }
      return positions;
    };
    exports.createWorker = function createWorker(fn) {
      var xURL = window.URL || window.webkitURL;
      var code = fn.toString();
      var objectUrl = xURL.createObjectURL(
        new Blob(["(" + code + ").call(this);"], { type: "text/javascript" })
      );
      var worker = new Worker(objectUrl);
      xURL.revokeObjectURL(objectUrl);
      return worker;
    };
  }
});

// ../../node_modules/graphology-layout-forceatlas2/defaults.js
var require_defaults = __commonJS({
  "../../node_modules/graphology-layout-forceatlas2/defaults.js"(exports, module) {
    module.exports = {
      linLogMode: false,
      outboundAttractionDistribution: false,
      adjustSizes: false,
      edgeWeightInfluence: 1,
      scalingRatio: 1,
      strongGravityMode: false,
      gravity: 1,
      slowDown: 1,
      barnesHutOptimize: false,
      barnesHutTheta: 0.5
    };
  }
});

// ../../node_modules/graphology-layout-forceatlas2/index.js
var require_graphology_layout_forceatlas2 = __commonJS({
  "../../node_modules/graphology-layout-forceatlas2/index.js"(exports, module) {
    var isGraph = require_is_graph();
    var createEdgeWeightGetter = require_getters().createEdgeWeightGetter;
    var iterate = require_iterate();
    var helpers = require_helpers();
    var DEFAULT_SETTINGS = require_defaults();
    function abstractSynchronousLayout(assign2, graph, params) {
      if (!isGraph(graph))
        throw new Error(
          "graphology-layout-forceatlas2: the given graph is not a valid graphology instance."
        );
      if (typeof params === "number") params = { iterations: params };
      var iterations = params.iterations;
      if (typeof iterations !== "number")
        throw new Error(
          "graphology-layout-forceatlas2: invalid number of iterations."
        );
      if (iterations <= 0)
        throw new Error(
          "graphology-layout-forceatlas2: you should provide a positive number of iterations."
        );
      var getEdgeWeight = createEdgeWeightGetter(
        "getEdgeWeight" in params ? params.getEdgeWeight : "weight"
      ).fromEntry;
      var outputReducer = typeof params.outputReducer === "function" ? params.outputReducer : null;
      var settings = helpers.assign({}, DEFAULT_SETTINGS, params.settings);
      var validationError = helpers.validateSettings(settings);
      if (validationError)
        throw new Error(
          "graphology-layout-forceatlas2: " + validationError.message
        );
      var matrices = helpers.graphToByteArrays(graph, getEdgeWeight);
      var i;
      for (i = 0; i < iterations; i++)
        iterate(settings, matrices.nodes, matrices.edges);
      if (assign2) {
        helpers.assignLayoutChanges(graph, matrices.nodes, outputReducer);
        return;
      }
      return helpers.collectLayoutChanges(graph, matrices.nodes);
    }
    function inferSettings(graph) {
      var order = typeof graph === "number" ? graph : graph.order;
      return {
        barnesHutOptimize: order > 2e3,
        strongGravityMode: true,
        gravity: 0.05,
        scalingRatio: 10,
        slowDown: 1 + Math.log(order)
      };
    }
    var synchronousLayout = abstractSynchronousLayout.bind(null, false);
    synchronousLayout.assign = abstractSynchronousLayout.bind(null, true);
    synchronousLayout.inferSettings = inferSettings;
    module.exports = synchronousLayout;
  }
});

// ../../node_modules/obliterator/iterator.js
var require_iterator = __commonJS({
  "../../node_modules/obliterator/iterator.js"(exports, module) {
    function Iterator(next) {
      if (typeof next !== "function")
        throw new Error("obliterator/iterator: expecting a function!");
      this.next = next;
    }
    if (typeof Symbol !== "undefined")
      Iterator.prototype[Symbol.iterator] = function() {
        return this;
      };
    Iterator.of = function() {
      var args = arguments, l = args.length, i = 0;
      return new Iterator(function() {
        if (i >= l) return { done: true };
        return { done: false, value: args[i++] };
      });
    };
    Iterator.empty = function() {
      var iterator = new Iterator(function() {
        return { done: true };
      });
      return iterator;
    };
    Iterator.fromSequence = function(sequence) {
      var i = 0, l = sequence.length;
      return new Iterator(function() {
        if (i >= l) return { done: true };
        return { done: false, value: sequence[i++] };
      });
    };
    Iterator.is = function(value) {
      if (value instanceof Iterator) return true;
      return typeof value === "object" && value !== null && typeof value.next === "function";
    };
    module.exports = Iterator;
  }
});

// ../../node_modules/obliterator/support.js
var require_support = __commonJS({
  "../../node_modules/obliterator/support.js"(exports) {
    exports.ARRAY_BUFFER_SUPPORT = typeof ArrayBuffer !== "undefined";
    exports.SYMBOL_SUPPORT = typeof Symbol !== "undefined";
  }
});

// ../../node_modules/obliterator/foreach.js
var require_foreach = __commonJS({
  "../../node_modules/obliterator/foreach.js"(exports, module) {
    var support = require_support();
    var ARRAY_BUFFER_SUPPORT = support.ARRAY_BUFFER_SUPPORT;
    var SYMBOL_SUPPORT = support.SYMBOL_SUPPORT;
    module.exports = function forEach(iterable, callback) {
      var iterator, k, i, l, s;
      if (!iterable) throw new Error("obliterator/forEach: invalid iterable.");
      if (typeof callback !== "function")
        throw new Error("obliterator/forEach: expecting a callback.");
      if (Array.isArray(iterable) || ARRAY_BUFFER_SUPPORT && ArrayBuffer.isView(iterable) || typeof iterable === "string" || iterable.toString() === "[object Arguments]") {
        for (i = 0, l = iterable.length; i < l; i++) callback(iterable[i], i);
        return;
      }
      if (typeof iterable.forEach === "function") {
        iterable.forEach(callback);
        return;
      }
      if (SYMBOL_SUPPORT && Symbol.iterator in iterable && typeof iterable.next !== "function") {
        iterable = iterable[Symbol.iterator]();
      }
      if (typeof iterable.next === "function") {
        iterator = iterable;
        i = 0;
        while (s = iterator.next(), s.done !== true) {
          callback(s.value, i);
          i++;
        }
        return;
      }
      for (k in iterable) {
        if (iterable.hasOwnProperty(k)) {
          callback(iterable[k], k);
        }
      }
      return;
    };
  }
});

// ../../node_modules/mnemonist/queue.js
var require_queue = __commonJS({
  "../../node_modules/mnemonist/queue.js"(exports, module) {
    var Iterator = require_iterator();
    var forEach = require_foreach();
    function Queue() {
      this.clear();
    }
    Queue.prototype.clear = function() {
      this.items = [];
      this.offset = 0;
      this.size = 0;
    };
    Queue.prototype.enqueue = function(item) {
      this.items.push(item);
      return ++this.size;
    };
    Queue.prototype.dequeue = function() {
      if (!this.size)
        return;
      var item = this.items[this.offset];
      if (++this.offset * 2 >= this.items.length) {
        this.items = this.items.slice(this.offset);
        this.offset = 0;
      }
      this.size--;
      return item;
    };
    Queue.prototype.peek = function() {
      if (!this.size)
        return;
      return this.items[this.offset];
    };
    Queue.prototype.forEach = function(callback, scope) {
      scope = arguments.length > 1 ? scope : this;
      for (var i = this.offset, j = 0, l = this.items.length; i < l; i++, j++)
        callback.call(scope, this.items[i], j, this);
    };
    Queue.prototype.toArray = function() {
      return this.items.slice(this.offset);
    };
    Queue.prototype.values = function() {
      var items = this.items, i = this.offset;
      return new Iterator(function() {
        if (i >= items.length)
          return {
            done: true
          };
        var value = items[i];
        i++;
        return {
          value,
          done: false
        };
      });
    };
    Queue.prototype.entries = function() {
      var items = this.items, i = this.offset, j = 0;
      return new Iterator(function() {
        if (i >= items.length)
          return {
            done: true
          };
        var value = items[i];
        i++;
        return {
          value: [j++, value],
          done: false
        };
      });
    };
    if (typeof Symbol !== "undefined")
      Queue.prototype[Symbol.iterator] = Queue.prototype.values;
    Queue.prototype.toString = function() {
      return this.toArray().join(",");
    };
    Queue.prototype.toJSON = function() {
      return this.toArray();
    };
    Queue.prototype.inspect = function() {
      var array = this.toArray();
      Object.defineProperty(array, "constructor", {
        value: Queue,
        enumerable: false
      });
      return array;
    };
    if (typeof Symbol !== "undefined")
      Queue.prototype[Symbol.for("nodejs.util.inspect.custom")] = Queue.prototype.inspect;
    Queue.from = function(iterable) {
      var queue = new Queue();
      forEach(iterable, function(value) {
        queue.enqueue(value);
      });
      return queue;
    };
    Queue.of = function() {
      return Queue.from(arguments);
    };
    module.exports = Queue;
  }
});

// ../../node_modules/@yomguithereal/helpers/extend.js
var require_extend = __commonJS({
  "../../node_modules/@yomguithereal/helpers/extend.js"(exports, module) {
    module.exports = function extend(array, values) {
      var l2 = values.length;
      if (l2 === 0)
        return;
      var l1 = array.length;
      array.length += l2;
      for (var i = 0; i < l2; i++)
        array[l1 + i] = values[i];
    };
  }
});

// ../../node_modules/graphology-shortest-path/unweighted.js
var require_unweighted = __commonJS({
  "../../node_modules/graphology-shortest-path/unweighted.js"(exports) {
    var isGraph = require_is_graph();
    var Queue = require_queue();
    var extend = require_extend();
    function bidirectional2(graph, source, target) {
      if (!isGraph(graph))
        throw new Error("graphology-shortest-path: invalid graphology instance.");
      if (arguments.length < 3)
        throw new Error(
          "graphology-shortest-path: invalid number of arguments. Expecting at least 3."
        );
      if (!graph.hasNode(source))
        throw new Error(
          'graphology-shortest-path: the "' + source + '" source node does not exist in the given graph.'
        );
      if (!graph.hasNode(target))
        throw new Error(
          'graphology-shortest-path: the "' + target + '" target node does not exist in the given graph.'
        );
      source = "" + source;
      target = "" + target;
      if (source === target) {
        return [source];
      }
      var getPredecessors = graph.inboundNeighbors.bind(graph), getSuccessors = graph.outboundNeighbors.bind(graph);
      var predecessor = {}, successor = {};
      predecessor[source] = null;
      successor[target] = null;
      var forwardFringe = [source], reverseFringe = [target], currentFringe, node, neighbors, neighbor, i, j, l, m;
      var found = false;
      outer: while (forwardFringe.length && reverseFringe.length) {
        if (forwardFringe.length <= reverseFringe.length) {
          currentFringe = forwardFringe;
          forwardFringe = [];
          for (i = 0, l = currentFringe.length; i < l; i++) {
            node = currentFringe[i];
            neighbors = getSuccessors(node);
            for (j = 0, m = neighbors.length; j < m; j++) {
              neighbor = neighbors[j];
              if (!(neighbor in predecessor)) {
                forwardFringe.push(neighbor);
                predecessor[neighbor] = node;
              }
              if (neighbor in successor) {
                found = true;
                break outer;
              }
            }
          }
        } else {
          currentFringe = reverseFringe;
          reverseFringe = [];
          for (i = 0, l = currentFringe.length; i < l; i++) {
            node = currentFringe[i];
            neighbors = getPredecessors(node);
            for (j = 0, m = neighbors.length; j < m; j++) {
              neighbor = neighbors[j];
              if (!(neighbor in successor)) {
                reverseFringe.push(neighbor);
                successor[neighbor] = node;
              }
              if (neighbor in predecessor) {
                found = true;
                break outer;
              }
            }
          }
        }
      }
      if (!found) return null;
      var path8 = [];
      while (neighbor) {
        path8.unshift(neighbor);
        neighbor = predecessor[neighbor];
      }
      neighbor = successor[path8[path8.length - 1]];
      while (neighbor) {
        path8.push(neighbor);
        neighbor = successor[neighbor];
      }
      return path8.length ? path8 : null;
    }
    function singleSource(graph, source) {
      if (!isGraph(graph))
        throw new Error("graphology-shortest-path: invalid graphology instance.");
      if (arguments.length < 2)
        throw new Error(
          "graphology-shortest-path: invalid number of arguments. Expecting at least 2."
        );
      if (!graph.hasNode(source))
        throw new Error(
          'graphology-shortest-path: the "' + source + '" source node does not exist in the given graph.'
        );
      source = "" + source;
      var nextLevel = {}, paths = {}, currentLevel, neighbors, v, w, i, l;
      nextLevel[source] = true;
      paths[source] = [source];
      while (Object.keys(nextLevel).length) {
        currentLevel = nextLevel;
        nextLevel = {};
        for (v in currentLevel) {
          neighbors = graph.outboundNeighbors(v);
          for (i = 0, l = neighbors.length; i < l; i++) {
            w = neighbors[i];
            if (!paths[w]) {
              paths[w] = paths[v].concat(w);
              nextLevel[w] = true;
            }
          }
        }
      }
      return paths;
    }
    function asbtractSingleSourceLength(method, graph, source) {
      if (!isGraph(graph))
        throw new Error("graphology-shortest-path: invalid graphology instance.");
      if (!graph.hasNode(source))
        throw new Error(
          'graphology-shortest-path: the "' + source + '" source node does not exist in the given graph.'
        );
      source = "" + source;
      var seen = /* @__PURE__ */ new Set();
      var lengths = {}, level = 0;
      lengths[source] = 0;
      var currentLevel = [source];
      var i, l, node;
      while (currentLevel.length !== 0) {
        var nextLevel = [];
        for (i = 0, l = currentLevel.length; i < l; i++) {
          node = currentLevel[i];
          if (seen.has(node)) continue;
          seen.add(node);
          extend(nextLevel, graph[method](node));
          lengths[node] = level;
        }
        level++;
        currentLevel = nextLevel;
      }
      return lengths;
    }
    var singleSourceLength = asbtractSingleSourceLength.bind(
      null,
      "outboundNeighbors"
    );
    var undirectedSingleSourceLength = asbtractSingleSourceLength.bind(
      null,
      "neighbors"
    );
    function brandes(graph, source) {
      source = "" + source;
      var S = [], P = {}, sigma = {};
      var nodes = graph.nodes(), Dv, sigmav, neighbors, v, w, i, j, l, m;
      for (i = 0, l = nodes.length; i < l; i++) {
        v = nodes[i];
        P[v] = [];
        sigma[v] = 0;
      }
      var D = {};
      sigma[source] = 1;
      D[source] = 0;
      var queue = Queue.of(source);
      while (queue.size) {
        v = queue.dequeue();
        S.push(v);
        Dv = D[v];
        sigmav = sigma[v];
        neighbors = graph.outboundNeighbors(v);
        for (j = 0, m = neighbors.length; j < m; j++) {
          w = neighbors[j];
          if (!(w in D)) {
            queue.enqueue(w);
            D[w] = Dv + 1;
          }
          if (D[w] === Dv + 1) {
            sigma[w] += sigmav;
            P[w].push(v);
          }
        }
      }
      return [S, P, sigma];
    }
    exports.bidirectional = bidirectional2;
    exports.singleSource = singleSource;
    exports.singleSourceLength = singleSourceLength;
    exports.undirectedSingleSourceLength = undirectedSingleSourceLength;
    exports.brandes = brandes;
  }
});

// ../../node_modules/graphology-shortest-path/utils.js
var require_utils = __commonJS({
  "../../node_modules/graphology-shortest-path/utils.js"(exports) {
    var returnTrue = function() {
      return true;
    };
    exports.edgePathFromNodePath = function(graph, nodePath) {
      var l = nodePath.length;
      var i, source, target, edge;
      if (l < 2) {
        source = nodePath[0];
        edge = graph.multi ? graph.findEdge(source, source, returnTrue) : graph.edge(source, source);
        if (edge) return [edge];
        return [];
      }
      l--;
      var edgePath = new Array(l);
      for (i = 0; i < l; i++) {
        source = nodePath[i];
        target = nodePath[i + 1];
        edge = graph.multi ? graph.findOutboundEdge(source, target, returnTrue) : graph.edge(source, target);
        if (edge === void 0)
          throw new Error(
            "graphology-shortest-path: given path is impossible in given graph."
          );
        edgePath[i] = edge;
      }
      return edgePath;
    };
  }
});

// ../../node_modules/mnemonist/utils/comparators.js
var require_comparators = __commonJS({
  "../../node_modules/mnemonist/utils/comparators.js"(exports) {
    var DEFAULT_COMPARATOR = function(a, b) {
      if (a < b)
        return -1;
      if (a > b)
        return 1;
      return 0;
    };
    var DEFAULT_REVERSE_COMPARATOR = function(a, b) {
      if (a < b)
        return 1;
      if (a > b)
        return -1;
      return 0;
    };
    function reverseComparator(comparator) {
      return function(a, b) {
        return comparator(b, a);
      };
    }
    function createTupleComparator(size) {
      if (size === 2) {
        return function(a, b) {
          if (a[0] < b[0])
            return -1;
          if (a[0] > b[0])
            return 1;
          if (a[1] < b[1])
            return -1;
          if (a[1] > b[1])
            return 1;
          return 0;
        };
      }
      return function(a, b) {
        var i = 0;
        while (i < size) {
          if (a[i] < b[i])
            return -1;
          if (a[i] > b[i])
            return 1;
          i++;
        }
        return 0;
      };
    }
    exports.DEFAULT_COMPARATOR = DEFAULT_COMPARATOR;
    exports.DEFAULT_REVERSE_COMPARATOR = DEFAULT_REVERSE_COMPARATOR;
    exports.reverseComparator = reverseComparator;
    exports.createTupleComparator = createTupleComparator;
  }
});

// ../../node_modules/mnemonist/utils/typed-arrays.js
var require_typed_arrays = __commonJS({
  "../../node_modules/mnemonist/utils/typed-arrays.js"(exports) {
    var MAX_8BIT_INTEGER = Math.pow(2, 8) - 1;
    var MAX_16BIT_INTEGER = Math.pow(2, 16) - 1;
    var MAX_32BIT_INTEGER = Math.pow(2, 32) - 1;
    var MAX_SIGNED_8BIT_INTEGER = Math.pow(2, 7) - 1;
    var MAX_SIGNED_16BIT_INTEGER = Math.pow(2, 15) - 1;
    var MAX_SIGNED_32BIT_INTEGER = Math.pow(2, 31) - 1;
    exports.getPointerArray = function(size) {
      var maxIndex = size - 1;
      if (maxIndex <= MAX_8BIT_INTEGER)
        return Uint8Array;
      if (maxIndex <= MAX_16BIT_INTEGER)
        return Uint16Array;
      if (maxIndex <= MAX_32BIT_INTEGER)
        return Uint32Array;
      throw new Error("mnemonist: Pointer Array of size > 4294967295 is not supported.");
    };
    exports.getSignedPointerArray = function(size) {
      var maxIndex = size - 1;
      if (maxIndex <= MAX_SIGNED_8BIT_INTEGER)
        return Int8Array;
      if (maxIndex <= MAX_SIGNED_16BIT_INTEGER)
        return Int16Array;
      if (maxIndex <= MAX_SIGNED_32BIT_INTEGER)
        return Int32Array;
      return Float64Array;
    };
    exports.getNumberType = function(value) {
      if (value === (value | 0)) {
        if (Math.sign(value) === -1) {
          if (value <= 127 && value >= -128)
            return Int8Array;
          if (value <= 32767 && value >= -32768)
            return Int16Array;
          return Int32Array;
        } else {
          if (value <= 255)
            return Uint8Array;
          if (value <= 65535)
            return Uint16Array;
          return Uint32Array;
        }
      }
      return Float64Array;
    };
    var TYPE_PRIORITY = {
      Uint8Array: 1,
      Int8Array: 2,
      Uint16Array: 3,
      Int16Array: 4,
      Uint32Array: 5,
      Int32Array: 6,
      Float32Array: 7,
      Float64Array: 8
    };
    exports.getMinimalRepresentation = function(array, getter) {
      var maxType = null, maxPriority = 0, p, t, v, i, l;
      for (i = 0, l = array.length; i < l; i++) {
        v = getter ? getter(array[i]) : array[i];
        t = exports.getNumberType(v);
        p = TYPE_PRIORITY[t.name];
        if (p > maxPriority) {
          maxPriority = p;
          maxType = t;
        }
      }
      return maxType;
    };
    exports.isTypedArray = function(value) {
      return typeof ArrayBuffer !== "undefined" && ArrayBuffer.isView(value);
    };
    exports.concat = function() {
      var length = 0, i, o, l;
      for (i = 0, l = arguments.length; i < l; i++)
        length += arguments[i].length;
      var array = new arguments[0].constructor(length);
      for (i = 0, o = 0; i < l; i++) {
        array.set(arguments[i], o);
        o += arguments[i].length;
      }
      return array;
    };
    exports.indices = function(length) {
      var PointerArray = exports.getPointerArray(length);
      var array = new PointerArray(length);
      for (var i = 0; i < length; i++)
        array[i] = i;
      return array;
    };
  }
});

// ../../node_modules/mnemonist/utils/iterables.js
var require_iterables = __commonJS({
  "../../node_modules/mnemonist/utils/iterables.js"(exports) {
    var forEach = require_foreach();
    var typed = require_typed_arrays();
    function isArrayLike(target) {
      return Array.isArray(target) || typed.isTypedArray(target);
    }
    function guessLength(target) {
      if (typeof target.length === "number")
        return target.length;
      if (typeof target.size === "number")
        return target.size;
      return;
    }
    function toArray(target) {
      var l = guessLength(target);
      var array = typeof l === "number" ? new Array(l) : [];
      var i = 0;
      forEach(target, function(value) {
        array[i++] = value;
      });
      return array;
    }
    function toArrayWithIndices(target) {
      var l = guessLength(target);
      var IndexArray = typeof l === "number" ? typed.getPointerArray(l) : Array;
      var array = typeof l === "number" ? new Array(l) : [];
      var indices = typeof l === "number" ? new IndexArray(l) : [];
      var i = 0;
      forEach(target, function(value) {
        array[i] = value;
        indices[i] = i++;
      });
      return [array, indices];
    }
    exports.isArrayLike = isArrayLike;
    exports.guessLength = guessLength;
    exports.toArray = toArray;
    exports.toArrayWithIndices = toArrayWithIndices;
  }
});

// ../../node_modules/mnemonist/heap.js
var require_heap = __commonJS({
  "../../node_modules/mnemonist/heap.js"(exports, module) {
    var forEach = require_foreach();
    var comparators = require_comparators();
    var iterables = require_iterables();
    var DEFAULT_COMPARATOR = comparators.DEFAULT_COMPARATOR;
    var reverseComparator = comparators.reverseComparator;
    function siftDown(compare, heap, startIndex, i) {
      var item = heap[i], parentIndex, parent;
      while (i > startIndex) {
        parentIndex = i - 1 >> 1;
        parent = heap[parentIndex];
        if (compare(item, parent) < 0) {
          heap[i] = parent;
          i = parentIndex;
          continue;
        }
        break;
      }
      heap[i] = item;
    }
    function siftUp(compare, heap, i) {
      var endIndex = heap.length, startIndex = i, item = heap[i], childIndex = 2 * i + 1, rightIndex;
      while (childIndex < endIndex) {
        rightIndex = childIndex + 1;
        if (rightIndex < endIndex && compare(heap[childIndex], heap[rightIndex]) >= 0) {
          childIndex = rightIndex;
        }
        heap[i] = heap[childIndex];
        i = childIndex;
        childIndex = 2 * i + 1;
      }
      heap[i] = item;
      siftDown(compare, heap, startIndex, i);
    }
    function push(compare, heap, item) {
      heap.push(item);
      siftDown(compare, heap, 0, heap.length - 1);
    }
    function pop(compare, heap) {
      var lastItem = heap.pop();
      if (heap.length !== 0) {
        var item = heap[0];
        heap[0] = lastItem;
        siftUp(compare, heap, 0);
        return item;
      }
      return lastItem;
    }
    function replace(compare, heap, item) {
      if (heap.length === 0)
        throw new Error("mnemonist/heap.replace: cannot pop an empty heap.");
      var popped = heap[0];
      heap[0] = item;
      siftUp(compare, heap, 0);
      return popped;
    }
    function pushpop(compare, heap, item) {
      var tmp;
      if (heap.length !== 0 && compare(heap[0], item) < 0) {
        tmp = heap[0];
        heap[0] = item;
        item = tmp;
        siftUp(compare, heap, 0);
      }
      return item;
    }
    function heapify(compare, array) {
      var n = array.length, l = n >> 1, i = l;
      while (--i >= 0)
        siftUp(compare, array, i);
    }
    function consume(compare, heap) {
      var l = heap.length, i = 0;
      var array = new Array(l);
      while (i < l)
        array[i++] = pop(compare, heap);
      return array;
    }
    function nsmallest(compare, n, iterable) {
      if (arguments.length === 2) {
        iterable = n;
        n = compare;
        compare = DEFAULT_COMPARATOR;
      }
      var reverseCompare = reverseComparator(compare);
      var i, l, v;
      var min = Infinity;
      var result;
      if (n === 1) {
        if (iterables.isArrayLike(iterable)) {
          for (i = 0, l = iterable.length; i < l; i++) {
            v = iterable[i];
            if (min === Infinity || compare(v, min) < 0)
              min = v;
          }
          result = new iterable.constructor(1);
          result[0] = min;
          return result;
        }
        forEach(iterable, function(value) {
          if (min === Infinity || compare(value, min) < 0)
            min = value;
        });
        return [min];
      }
      if (iterables.isArrayLike(iterable)) {
        if (n >= iterable.length)
          return iterable.slice().sort(compare);
        result = iterable.slice(0, n);
        heapify(reverseCompare, result);
        for (i = n, l = iterable.length; i < l; i++)
          if (reverseCompare(iterable[i], result[0]) > 0)
            replace(reverseCompare, result, iterable[i]);
        return result.sort(compare);
      }
      var size = iterables.guessLength(iterable);
      if (size !== null && size < n)
        n = size;
      result = new Array(n);
      i = 0;
      forEach(iterable, function(value) {
        if (i < n) {
          result[i] = value;
        } else {
          if (i === n)
            heapify(reverseCompare, result);
          if (reverseCompare(value, result[0]) > 0)
            replace(reverseCompare, result, value);
        }
        i++;
      });
      if (result.length > i)
        result.length = i;
      return result.sort(compare);
    }
    function nlargest(compare, n, iterable) {
      if (arguments.length === 2) {
        iterable = n;
        n = compare;
        compare = DEFAULT_COMPARATOR;
      }
      var reverseCompare = reverseComparator(compare);
      var i, l, v;
      var max = -Infinity;
      var result;
      if (n === 1) {
        if (iterables.isArrayLike(iterable)) {
          for (i = 0, l = iterable.length; i < l; i++) {
            v = iterable[i];
            if (max === -Infinity || compare(v, max) > 0)
              max = v;
          }
          result = new iterable.constructor(1);
          result[0] = max;
          return result;
        }
        forEach(iterable, function(value) {
          if (max === -Infinity || compare(value, max) > 0)
            max = value;
        });
        return [max];
      }
      if (iterables.isArrayLike(iterable)) {
        if (n >= iterable.length)
          return iterable.slice().sort(reverseCompare);
        result = iterable.slice(0, n);
        heapify(compare, result);
        for (i = n, l = iterable.length; i < l; i++)
          if (compare(iterable[i], result[0]) > 0)
            replace(compare, result, iterable[i]);
        return result.sort(reverseCompare);
      }
      var size = iterables.guessLength(iterable);
      if (size !== null && size < n)
        n = size;
      result = new Array(n);
      i = 0;
      forEach(iterable, function(value) {
        if (i < n) {
          result[i] = value;
        } else {
          if (i === n)
            heapify(compare, result);
          if (compare(value, result[0]) > 0)
            replace(compare, result, value);
        }
        i++;
      });
      if (result.length > i)
        result.length = i;
      return result.sort(reverseCompare);
    }
    function Heap(comparator) {
      this.clear();
      this.comparator = comparator || DEFAULT_COMPARATOR;
      if (typeof this.comparator !== "function")
        throw new Error("mnemonist/Heap.constructor: given comparator should be a function.");
    }
    Heap.prototype.clear = function() {
      this.items = [];
      this.size = 0;
    };
    Heap.prototype.push = function(item) {
      push(this.comparator, this.items, item);
      return ++this.size;
    };
    Heap.prototype.peek = function() {
      return this.items[0];
    };
    Heap.prototype.pop = function() {
      if (this.size !== 0)
        this.size--;
      return pop(this.comparator, this.items);
    };
    Heap.prototype.replace = function(item) {
      return replace(this.comparator, this.items, item);
    };
    Heap.prototype.pushpop = function(item) {
      return pushpop(this.comparator, this.items, item);
    };
    Heap.prototype.consume = function() {
      this.size = 0;
      return consume(this.comparator, this.items);
    };
    Heap.prototype.toArray = function() {
      return consume(this.comparator, this.items.slice());
    };
    Heap.prototype.inspect = function() {
      var proxy = this.toArray();
      Object.defineProperty(proxy, "constructor", {
        value: Heap,
        enumerable: false
      });
      return proxy;
    };
    if (typeof Symbol !== "undefined")
      Heap.prototype[Symbol.for("nodejs.util.inspect.custom")] = Heap.prototype.inspect;
    function MaxHeap(comparator) {
      this.clear();
      this.comparator = comparator || DEFAULT_COMPARATOR;
      if (typeof this.comparator !== "function")
        throw new Error("mnemonist/MaxHeap.constructor: given comparator should be a function.");
      this.comparator = reverseComparator(this.comparator);
    }
    MaxHeap.prototype = Heap.prototype;
    Heap.from = function(iterable, comparator) {
      var heap = new Heap(comparator);
      var items;
      if (iterables.isArrayLike(iterable))
        items = iterable.slice();
      else
        items = iterables.toArray(iterable);
      heapify(heap.comparator, items);
      heap.items = items;
      heap.size = items.length;
      return heap;
    };
    MaxHeap.from = function(iterable, comparator) {
      var heap = new MaxHeap(comparator);
      var items;
      if (iterables.isArrayLike(iterable))
        items = iterable.slice();
      else
        items = iterables.toArray(iterable);
      heapify(heap.comparator, items);
      heap.items = items;
      heap.size = items.length;
      return heap;
    };
    Heap.siftUp = siftUp;
    Heap.siftDown = siftDown;
    Heap.push = push;
    Heap.pop = pop;
    Heap.replace = replace;
    Heap.pushpop = pushpop;
    Heap.heapify = heapify;
    Heap.consume = consume;
    Heap.nsmallest = nsmallest;
    Heap.nlargest = nlargest;
    Heap.MinHeap = Heap;
    Heap.MaxHeap = MaxHeap;
    module.exports = Heap;
  }
});

// ../../node_modules/graphology-shortest-path/dijkstra.js
var require_dijkstra = __commonJS({
  "../../node_modules/graphology-shortest-path/dijkstra.js"(exports) {
    var isGraph = require_is_graph();
    var createEdgeWeightGetter = require_getters().createEdgeWeightGetter;
    var Heap = require_heap();
    var DEFAULT_WEIGHT_ATTRIBUTE = "weight";
    function DIJKSTRA_HEAP_COMPARATOR(a, b) {
      if (a[0] > b[0]) return 1;
      if (a[0] < b[0]) return -1;
      if (a[1] > b[1]) return 1;
      if (a[1] < b[1]) return -1;
      if (a[2] > b[2]) return 1;
      if (a[2] < b[2]) return -1;
      return 0;
    }
    function BRANDES_DIJKSTRA_HEAP_COMPARATOR(a, b) {
      if (a[0] > b[0]) return 1;
      if (a[0] < b[0]) return -1;
      if (a[1] > b[1]) return 1;
      if (a[1] < b[1]) return -1;
      if (a[2] > b[2]) return 1;
      if (a[2] < b[2]) return -1;
      if (a[3] > b[3]) return 1;
      if (a[3] < b[3]) return -1;
      return 0;
    }
    function abstractBidirectionalDijkstra(graph, source, target, getEdgeWeight) {
      source = "" + source;
      target = "" + target;
      if (!isGraph(graph))
        throw new Error(
          "graphology-shortest-path/dijkstra: invalid graphology instance."
        );
      if (source && !graph.hasNode(source))
        throw new Error(
          'graphology-shortest-path/dijkstra: the "' + source + '" source node does not exist in the given graph.'
        );
      if (target && !graph.hasNode(target))
        throw new Error(
          'graphology-shortest-path/dijkstra: the "' + target + '" target node does not exist in the given graph.'
        );
      getEdgeWeight = createEdgeWeightGetter(
        getEdgeWeight || DEFAULT_WEIGHT_ATTRIBUTE
      ).fromMinimalEntry;
      if (source === target) return [0, [source]];
      var distances = [{}, {}], paths = [{}, {}], fringe = [
        new Heap(DIJKSTRA_HEAP_COMPARATOR),
        new Heap(DIJKSTRA_HEAP_COMPARATOR)
      ], seen = [{}, {}];
      paths[0][source] = [source];
      paths[1][target] = [target];
      seen[0][source] = 0;
      seen[1][target] = 0;
      var finalPath = [], finalDistance = Infinity;
      var count = 0, dir = 1, item, edges, cost, d, v, u, e, i, l;
      fringe[0].push([0, count++, source]);
      fringe[1].push([0, count++, target]);
      while (fringe[0].size && fringe[1].size) {
        dir = 1 - dir;
        item = fringe[dir].pop();
        d = item[0];
        v = item[2];
        if (v in distances[dir]) continue;
        distances[dir][v] = d;
        if (v in distances[1 - dir]) return [finalDistance, finalPath];
        edges = dir === 1 ? graph.inboundEdges(v) : graph.outboundEdges(v);
        for (i = 0, l = edges.length; i < l; i++) {
          e = edges[i];
          u = graph.opposite(v, e);
          cost = distances[dir][v] + getEdgeWeight(e, graph.getEdgeAttributes(e));
          if (u in distances[dir] && cost < distances[dir][u]) {
            throw Error(
              "graphology-shortest-path/dijkstra: contradictory paths found. Do some of your edges have a negative weight?"
            );
          } else if (!(u in seen[dir]) || cost < seen[dir][u]) {
            seen[dir][u] = cost;
            fringe[dir].push([cost, count++, u]);
            paths[dir][u] = paths[dir][v].concat(u);
            if (u in seen[0] && u in seen[1]) {
              d = seen[0][u] + seen[1][u];
              if (finalPath.length === 0 || finalDistance > d) {
                finalDistance = d;
                finalPath = paths[0][u].concat(paths[1][u].slice(0, -1).reverse());
              }
            }
          }
        }
      }
      return [Infinity, null];
    }
    function abstractDijkstraMultisource(graph, sources, getEdgeWeight, cutoff, target, paths) {
      if (!isGraph(graph))
        throw new Error(
          "graphology-shortest-path/dijkstra: invalid graphology instance."
        );
      if (target && !graph.hasNode(target))
        throw new Error(
          'graphology-shortest-path/dijkstra: the "' + target + '" target node does not exist in the given graph.'
        );
      getEdgeWeight = createEdgeWeightGetter(
        getEdgeWeight || DEFAULT_WEIGHT_ATTRIBUTE
      ).fromMinimalEntry;
      var distances = {}, seen = {}, fringe = new Heap(DIJKSTRA_HEAP_COMPARATOR);
      var count = 0, edges, item, cost, v, u, e, d, i, j, l, m;
      for (i = 0, l = sources.length; i < l; i++) {
        v = sources[i];
        seen[v] = 0;
        fringe.push([0, count++, v]);
        if (paths) paths[v] = [v];
      }
      while (fringe.size) {
        item = fringe.pop();
        d = item[0];
        v = item[2];
        if (v in distances) continue;
        distances[v] = d;
        if (v === target) break;
        edges = graph.outboundEdges(v);
        for (j = 0, m = edges.length; j < m; j++) {
          e = edges[j];
          u = graph.opposite(v, e);
          cost = getEdgeWeight(e, graph.getEdgeAttributes(e)) + distances[v];
          if (cutoff && cost > cutoff) continue;
          if (u in distances && cost < distances[u]) {
            throw Error(
              "graphology-shortest-path/dijkstra: contradictory paths found. Do some of your edges have a negative weight?"
            );
          } else if (!(u in seen) || cost < seen[u]) {
            seen[u] = cost;
            fringe.push([cost, count++, u]);
            if (paths) paths[u] = paths[v].concat(u);
          }
        }
      }
      return distances;
    }
    function singleSourceDijkstra(graph, source, getEdgeWeight) {
      var paths = {};
      abstractDijkstraMultisource(graph, [source], getEdgeWeight, 0, null, paths);
      return paths;
    }
    function bidirectionalDijkstra(graph, source, target, getEdgeWeight) {
      return abstractBidirectionalDijkstra(graph, source, target, getEdgeWeight)[1];
    }
    function brandes(graph, source, getEdgeWeight) {
      source = "" + source;
      getEdgeWeight = createEdgeWeightGetter(
        getEdgeWeight || DEFAULT_WEIGHT_ATTRIBUTE
      ).fromMinimalEntry;
      var S = [], P = {}, sigma = {};
      var nodes = graph.nodes(), edges, item, pred, dist, cost, v, w, e, i, l;
      for (i = 0, l = nodes.length; i < l; i++) {
        v = nodes[i];
        P[v] = [];
        sigma[v] = 0;
      }
      var D = {};
      sigma[source] = 1;
      var seen = {};
      seen[source] = 0;
      var count = 0;
      var Q = new Heap(BRANDES_DIJKSTRA_HEAP_COMPARATOR);
      Q.push([0, count++, source, source]);
      while (Q.size) {
        item = Q.pop();
        dist = item[0];
        pred = item[2];
        v = item[3];
        if (v in D) continue;
        sigma[v] += sigma[pred];
        S.push(v);
        D[v] = dist;
        edges = graph.outboundEdges(v);
        for (i = 0, l = edges.length; i < l; i++) {
          e = edges[i];
          w = graph.opposite(v, e);
          cost = dist + getEdgeWeight(e, graph.getEdgeAttributes(e));
          if (!(w in D) && (!(w in seen) || cost < seen[w])) {
            seen[w] = cost;
            Q.push([cost, count++, v, w]);
            sigma[w] = 0;
            P[w] = [v];
          } else if (cost === seen[w]) {
            sigma[w] += sigma[v];
            P[w].push(v);
          }
        }
      }
      return [S, P, sigma];
    }
    exports.bidirectional = bidirectionalDijkstra;
    exports.singleSource = singleSourceDijkstra;
    exports.brandes = brandes;
  }
});

// ../../node_modules/graphology-shortest-path/astar.js
var require_astar = __commonJS({
  "../../node_modules/graphology-shortest-path/astar.js"(exports) {
    var isGraph = require_is_graph();
    var createEdgeWeightGetter = require_getters().createEdgeWeightGetter;
    var Heap = require_heap();
    var DEFAULT_WEIGHT_ATTRIBUTE = "weight";
    function ASTAR_HEAP_COMPARATOR(a, b) {
      if (a[0] > b[0]) return 1;
      if (a[0] < b[0]) return -1;
      if (a[1] > b[1]) return 1;
      if (a[1] < b[1]) return -1;
      return 0;
    }
    function bidirectionalAstar(graph, source, target, getEdgeWeight, heuristic, options) {
      if (!isGraph(graph))
        throw new Error(
          "graphology-shortest-path/astar: invalid graphology instance."
        );
      if (source && !graph.hasNode(source))
        throw new Error(
          'graphology-shortest-path/astar: the "' + source + '" source node does not exist in the given graph.'
        );
      if (target && !graph.hasNode(target))
        throw new Error(
          'graphology-shortest-path/astar: the "' + target + '" target node does not exist in the given graph.'
        );
      getEdgeWeight = createEdgeWeightGetter(
        getEdgeWeight || DEFAULT_WEIGHT_ATTRIBUTE
      ).fromMinimalEntry;
      if (source === target) return [source];
      heuristic = heuristic || function() {
        return 0;
      };
      options = options || {};
      var count = 0;
      var queue = new Heap(ASTAR_HEAP_COMPARATOR);
      queue.push([0, count++, source, 0, null]);
      var enqueued = {};
      var explored = {};
      var item;
      var curnode;
      var entry;
      var dist;
      var parent;
      var path8;
      var node;
      var qcost;
      var h;
      var cost;
      var ncost;
      var neighbor;
      function edgeCallback(edge, attr, s, t) {
        neighbor = curnode === s ? t : s;
        cost = getEdgeWeight(edge, attr);
        if (cost === null) return;
        ncost = dist + cost;
        if (enqueued.hasOwnProperty(neighbor)) {
          entry = enqueued[neighbor];
          qcost = entry[0];
          h = entry[1];
          if (qcost <= ncost) return;
        } else {
          h = heuristic(neighbor, target);
        }
        if (options.cutoff && ncost + h > options.cutoff) return;
        enqueued[neighbor] = [ncost, h];
        queue.push([ncost + h, count++, neighbor, ncost, curnode]);
      }
      while (queue.size !== 0) {
        item = queue.pop();
        curnode = item[2];
        dist = item[3];
        parent = item[4];
        if (curnode === target) {
          path8 = [curnode];
          node = parent;
          while (node !== null) {
            path8.push(node);
            node = explored[node];
          }
          path8.reverse();
          return path8;
        }
        if (explored.hasOwnProperty(curnode)) {
          if (explored[curnode] === null) continue;
          qcost = enqueued[curnode][0];
          if (qcost < dist) continue;
        }
        explored[curnode] = parent;
        graph.forEachOutboundEdge(curnode, edgeCallback);
      }
      return null;
    }
    exports.bidirectional = bidirectionalAstar;
  }
});

// ../../node_modules/graphology-shortest-path/index.js
var require_graphology_shortest_path = __commonJS({
  "../../node_modules/graphology-shortest-path/index.js"(exports) {
    var unweighted = require_unweighted();
    var utils = require_utils();
    exports.unweighted = unweighted;
    exports.dijkstra = require_dijkstra();
    exports.astar = require_astar();
    exports.bidirectional = unweighted.bidirectional;
    exports.singleSource = unweighted.singleSource;
    exports.singleSourceLength = unweighted.singleSourceLength;
    exports.undirectedSingleSourceLength = unweighted.undirectedSingleSourceLength;
    exports.brandes = unweighted.brandes;
    exports.edgePathFromNodePath = utils.edgePathFromNodePath;
  }
});

// src/worker.ts
import fs6 from "node:fs";
import path7 from "node:path";

// ../../packages/core/dist/loader.js
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
function parseSourceLine(location) {
  if (!location)
    return void 0;
  const match = location.match(/(\d+)/);
  if (!match)
    return void 0;
  const num = Number.parseInt(match[1], 10);
  return Number.isFinite(num) && num > 0 ? num : void 0;
}
function parseGraphifyJson(rawGraphText, rawAnalysisText) {
  let rawGraph = null;
  let rawAnalysis = null;
  try {
    const parsed = JSON.parse(rawGraphText);
    if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.links)) {
      return {
        rawGraph: null,
        rawAnalysis: null,
        error: 'Invalid graph.json structure: expected "nodes" and "links" arrays.'
      };
    }
    rawGraph = parsed;
  } catch (err) {
    return {
      rawGraph: null,
      rawAnalysis: null,
      error: `Failed to parse graph.json: ${err instanceof Error ? err.message : String(err)}`
    };
  }
  if (rawAnalysisText) {
    try {
      rawAnalysis = JSON.parse(rawAnalysisText);
    } catch {
      rawAnalysis = null;
    }
  }
  return { rawGraph, rawAnalysis };
}
function resolveGitHead(repoDir) {
  try {
    const out = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: repoDir,
      encoding: "utf8",
      timeout: 1500,
      stdio: ["ignore", "pipe", "ignore"]
    });
    const trimmed = out.trim();
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}
function resolveGraphFilePath(repoDir, relativeGraphPath = "graphify-out/graph.json") {
  const resolvedRoot = path.resolve(repoDir);
  const candidate = path.resolve(resolvedRoot, relativeGraphPath);
  if (candidate !== resolvedRoot && !candidate.startsWith(resolvedRoot + path.sep)) {
    return path.join(resolvedRoot, "graphify-out", "graph.json");
  }
  return candidate;
}
function missingGraphError(relativeGraphPath) {
  return `No graph found at ${relativeGraphPath}. Run: graphify extract . --code-only`;
}
function loadGraphifyFromDir(repoDir, relativeGraphPath = "graphify-out/graph.json") {
  const graphPath = resolveGraphFilePath(repoDir, relativeGraphPath);
  const headCommit = resolveGitHead(repoDir);
  if (!fs.existsSync(graphPath)) {
    return {
      rawGraph: null,
      rawAnalysis: null,
      graphPath,
      headCommit,
      error: missingGraphError(relativeGraphPath)
    };
  }
  let rawGraphText = "";
  try {
    rawGraphText = fs.readFileSync(graphPath, "utf8");
  } catch (err) {
    return {
      rawGraph: null,
      rawAnalysis: null,
      graphPath,
      headCommit,
      error: `Unable to read ${relativeGraphPath}: ${err instanceof Error ? err.message : String(err)}`
    };
  }
  const analysisPath = path.join(path.dirname(graphPath), ".graphify_analysis.json");
  let rawAnalysisText = null;
  if (fs.existsSync(analysisPath)) {
    try {
      rawAnalysisText = fs.readFileSync(analysisPath, "utf8");
    } catch {
      rawAnalysisText = null;
    }
  }
  const parsed = parseGraphifyJson(rawGraphText, rawAnalysisText);
  return {
    rawGraph: parsed.rawGraph,
    rawAnalysis: parsed.rawAnalysis,
    graphPath,
    headCommit,
    error: parsed.error
  };
}
function resolveSafeWorkspaceFile(workspaceRoot, sourceFile) {
  if (!sourceFile || path.isAbsolute(sourceFile)) {
    if (!sourceFile)
      return null;
  }
  const root = path.resolve(workspaceRoot);
  const candidate = path.isAbsolute(sourceFile) ? path.resolve(sourceFile) : path.resolve(root, sourceFile);
  if (candidate === root || !candidate.startsWith(root + path.sep)) {
    return null;
  }
  return candidate;
}

// ../../node_modules/graphology/dist/graphology.mjs
import { EventEmitter } from "node:events";
function assignPolyfill() {
  const target = arguments[0];
  for (let i = 1, l = arguments.length; i < l; i++) {
    if (!arguments[i]) continue;
    for (const k in arguments[i]) target[k] = arguments[i][k];
  }
  return target;
}
var assign = assignPolyfill;
if (typeof Object.assign === "function") assign = Object.assign;
function getMatchingEdge(graph, source, target, type) {
  const sourceData = graph._nodes.get(source);
  let edge = null;
  if (!sourceData) return edge;
  if (type === "mixed") {
    edge = sourceData.out && sourceData.out[target] || sourceData.undirected && sourceData.undirected[target];
  } else if (type === "directed") {
    edge = sourceData.out && sourceData.out[target];
  } else {
    edge = sourceData.undirected && sourceData.undirected[target];
  }
  return edge;
}
function isPlainObject(value) {
  return typeof value === "object" && value !== null;
}
function isEmpty(o) {
  let k;
  for (k in o) return false;
  return true;
}
function privateProperty(target, name, value) {
  Object.defineProperty(target, name, {
    enumerable: false,
    configurable: false,
    writable: true,
    value
  });
}
function readOnlyProperty(target, name, value) {
  const descriptor = {
    enumerable: true,
    configurable: true
  };
  if (typeof value === "function") {
    descriptor.get = value;
  } else {
    descriptor.value = value;
    descriptor.writable = false;
  }
  Object.defineProperty(target, name, descriptor);
}
function validateHints(hints) {
  if (!isPlainObject(hints)) return false;
  if (hints.attributes && !Array.isArray(hints.attributes)) return false;
  return true;
}
function incrementalIdStartingFromRandomByte() {
  let i = Math.floor(Math.random() * 256) & 255;
  return () => {
    return i++;
  };
}
function chain() {
  const iterables = arguments;
  let current = null;
  let i = -1;
  return {
    [Symbol.iterator]() {
      return this;
    },
    next() {
      let step = null;
      do {
        if (current === null) {
          i++;
          if (i >= iterables.length) return { done: true };
          current = iterables[i][Symbol.iterator]();
        }
        step = current.next();
        if (step.done) {
          current = null;
          continue;
        }
        break;
      } while (true);
      return step;
    }
  };
}
function emptyIterator() {
  return {
    [Symbol.iterator]() {
      return this;
    },
    next() {
      return { done: true };
    }
  };
}
var GraphError = class extends Error {
  constructor(message) {
    super();
    this.name = "GraphError";
    this.message = message;
  }
};
var InvalidArgumentsGraphError = class _InvalidArgumentsGraphError extends GraphError {
  constructor(message) {
    super(message);
    this.name = "InvalidArgumentsGraphError";
    if (typeof Error.captureStackTrace === "function")
      Error.captureStackTrace(
        this,
        _InvalidArgumentsGraphError.prototype.constructor
      );
  }
};
var NotFoundGraphError = class _NotFoundGraphError extends GraphError {
  constructor(message) {
    super(message);
    this.name = "NotFoundGraphError";
    if (typeof Error.captureStackTrace === "function")
      Error.captureStackTrace(this, _NotFoundGraphError.prototype.constructor);
  }
};
var UsageGraphError = class _UsageGraphError extends GraphError {
  constructor(message) {
    super(message);
    this.name = "UsageGraphError";
    if (typeof Error.captureStackTrace === "function")
      Error.captureStackTrace(this, _UsageGraphError.prototype.constructor);
  }
};
function MixedNodeData(key, attributes) {
  this.key = key;
  this.attributes = attributes;
  this.clear();
}
MixedNodeData.prototype.clear = function() {
  this.inDegree = 0;
  this.outDegree = 0;
  this.undirectedDegree = 0;
  this.undirectedLoops = 0;
  this.directedLoops = 0;
  this.in = {};
  this.out = {};
  this.undirected = {};
};
function DirectedNodeData(key, attributes) {
  this.key = key;
  this.attributes = attributes;
  this.clear();
}
DirectedNodeData.prototype.clear = function() {
  this.inDegree = 0;
  this.outDegree = 0;
  this.directedLoops = 0;
  this.in = {};
  this.out = {};
};
function UndirectedNodeData(key, attributes) {
  this.key = key;
  this.attributes = attributes;
  this.clear();
}
UndirectedNodeData.prototype.clear = function() {
  this.undirectedDegree = 0;
  this.undirectedLoops = 0;
  this.undirected = {};
};
function EdgeData(undirected, key, source, target, attributes) {
  this.key = key;
  this.attributes = attributes;
  this.undirected = undirected;
  this.source = source;
  this.target = target;
}
EdgeData.prototype.attach = function() {
  let outKey = "out";
  let inKey = "in";
  if (this.undirected) outKey = inKey = "undirected";
  const source = this.source.key;
  const target = this.target.key;
  this.source[outKey][target] = this;
  if (this.undirected && source === target) return;
  this.target[inKey][source] = this;
};
EdgeData.prototype.attachMulti = function() {
  let outKey = "out";
  let inKey = "in";
  const source = this.source.key;
  const target = this.target.key;
  if (this.undirected) outKey = inKey = "undirected";
  const adj = this.source[outKey];
  const head = adj[target];
  if (typeof head === "undefined") {
    adj[target] = this;
    if (!(this.undirected && source === target)) {
      this.target[inKey][source] = this;
    }
    return;
  }
  head.previous = this;
  this.next = head;
  adj[target] = this;
  this.target[inKey][source] = this;
};
EdgeData.prototype.detach = function() {
  const source = this.source.key;
  const target = this.target.key;
  let outKey = "out";
  let inKey = "in";
  if (this.undirected) outKey = inKey = "undirected";
  delete this.source[outKey][target];
  delete this.target[inKey][source];
};
EdgeData.prototype.detachMulti = function() {
  const source = this.source.key;
  const target = this.target.key;
  let outKey = "out";
  let inKey = "in";
  if (this.undirected) outKey = inKey = "undirected";
  if (this.previous === void 0) {
    if (this.next === void 0) {
      delete this.source[outKey][target];
      delete this.target[inKey][source];
    } else {
      this.next.previous = void 0;
      this.source[outKey][target] = this.next;
      this.target[inKey][source] = this.next;
    }
  } else {
    this.previous.next = this.next;
    if (this.next !== void 0) {
      this.next.previous = this.previous;
    }
  }
};
var NODE = 0;
var SOURCE = 1;
var TARGET = 2;
var OPPOSITE = 3;
function findRelevantNodeData(graph, method, mode, nodeOrEdge, nameOrEdge, add1, add2) {
  let nodeData, edgeData, arg1, arg2;
  nodeOrEdge = "" + nodeOrEdge;
  if (mode === NODE) {
    nodeData = graph._nodes.get(nodeOrEdge);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.${method}: could not find the "${nodeOrEdge}" node in the graph.`
      );
    arg1 = nameOrEdge;
    arg2 = add1;
  } else if (mode === OPPOSITE) {
    nameOrEdge = "" + nameOrEdge;
    edgeData = graph._edges.get(nameOrEdge);
    if (!edgeData)
      throw new NotFoundGraphError(
        `Graph.${method}: could not find the "${nameOrEdge}" edge in the graph.`
      );
    const source = edgeData.source.key;
    const target = edgeData.target.key;
    if (nodeOrEdge === source) {
      nodeData = edgeData.target;
    } else if (nodeOrEdge === target) {
      nodeData = edgeData.source;
    } else {
      throw new NotFoundGraphError(
        `Graph.${method}: the "${nodeOrEdge}" node is not attached to the "${nameOrEdge}" edge (${source}, ${target}).`
      );
    }
    arg1 = add1;
    arg2 = add2;
  } else {
    edgeData = graph._edges.get(nodeOrEdge);
    if (!edgeData)
      throw new NotFoundGraphError(
        `Graph.${method}: could not find the "${nodeOrEdge}" edge in the graph.`
      );
    if (mode === SOURCE) {
      nodeData = edgeData.source;
    } else {
      nodeData = edgeData.target;
    }
    arg1 = nameOrEdge;
    arg2 = add1;
  }
  return [nodeData, arg1, arg2];
}
function attachNodeAttributeGetter(Class, method, mode) {
  Class.prototype[method] = function(nodeOrEdge, nameOrEdge, add1) {
    const [data, name] = findRelevantNodeData(
      this,
      method,
      mode,
      nodeOrEdge,
      nameOrEdge,
      add1
    );
    return data.attributes[name];
  };
}
function attachNodeAttributesGetter(Class, method, mode) {
  Class.prototype[method] = function(nodeOrEdge, nameOrEdge) {
    const [data] = findRelevantNodeData(
      this,
      method,
      mode,
      nodeOrEdge,
      nameOrEdge
    );
    return data.attributes;
  };
}
function attachNodeAttributeChecker(Class, method, mode) {
  Class.prototype[method] = function(nodeOrEdge, nameOrEdge, add1) {
    const [data, name] = findRelevantNodeData(
      this,
      method,
      mode,
      nodeOrEdge,
      nameOrEdge,
      add1
    );
    return data.attributes.hasOwnProperty(name);
  };
}
function attachNodeAttributeSetter(Class, method, mode) {
  Class.prototype[method] = function(nodeOrEdge, nameOrEdge, add1, add2) {
    const [data, name, value] = findRelevantNodeData(
      this,
      method,
      mode,
      nodeOrEdge,
      nameOrEdge,
      add1,
      add2
    );
    data.attributes[name] = value;
    this.emit("nodeAttributesUpdated", {
      key: data.key,
      type: "set",
      attributes: data.attributes,
      name
    });
    return this;
  };
}
function attachNodeAttributeUpdater(Class, method, mode) {
  Class.prototype[method] = function(nodeOrEdge, nameOrEdge, add1, add2) {
    const [data, name, updater] = findRelevantNodeData(
      this,
      method,
      mode,
      nodeOrEdge,
      nameOrEdge,
      add1,
      add2
    );
    if (typeof updater !== "function")
      throw new InvalidArgumentsGraphError(
        `Graph.${method}: updater should be a function.`
      );
    const attributes = data.attributes;
    const value = updater(attributes[name]);
    attributes[name] = value;
    this.emit("nodeAttributesUpdated", {
      key: data.key,
      type: "set",
      attributes: data.attributes,
      name
    });
    return this;
  };
}
function attachNodeAttributeRemover(Class, method, mode) {
  Class.prototype[method] = function(nodeOrEdge, nameOrEdge, add1) {
    const [data, name] = findRelevantNodeData(
      this,
      method,
      mode,
      nodeOrEdge,
      nameOrEdge,
      add1
    );
    delete data.attributes[name];
    this.emit("nodeAttributesUpdated", {
      key: data.key,
      type: "remove",
      attributes: data.attributes,
      name
    });
    return this;
  };
}
function attachNodeAttributesReplacer(Class, method, mode) {
  Class.prototype[method] = function(nodeOrEdge, nameOrEdge, add1) {
    const [data, attributes] = findRelevantNodeData(
      this,
      method,
      mode,
      nodeOrEdge,
      nameOrEdge,
      add1
    );
    if (!isPlainObject(attributes))
      throw new InvalidArgumentsGraphError(
        `Graph.${method}: provided attributes are not a plain object.`
      );
    data.attributes = attributes;
    this.emit("nodeAttributesUpdated", {
      key: data.key,
      type: "replace",
      attributes: data.attributes
    });
    return this;
  };
}
function attachNodeAttributesMerger(Class, method, mode) {
  Class.prototype[method] = function(nodeOrEdge, nameOrEdge, add1) {
    const [data, attributes] = findRelevantNodeData(
      this,
      method,
      mode,
      nodeOrEdge,
      nameOrEdge,
      add1
    );
    if (!isPlainObject(attributes))
      throw new InvalidArgumentsGraphError(
        `Graph.${method}: provided attributes are not a plain object.`
      );
    assign(data.attributes, attributes);
    this.emit("nodeAttributesUpdated", {
      key: data.key,
      type: "merge",
      attributes: data.attributes,
      data: attributes
    });
    return this;
  };
}
function attachNodeAttributesUpdater(Class, method, mode) {
  Class.prototype[method] = function(nodeOrEdge, nameOrEdge, add1) {
    const [data, updater] = findRelevantNodeData(
      this,
      method,
      mode,
      nodeOrEdge,
      nameOrEdge,
      add1
    );
    if (typeof updater !== "function")
      throw new InvalidArgumentsGraphError(
        `Graph.${method}: provided updater is not a function.`
      );
    data.attributes = updater(data.attributes);
    this.emit("nodeAttributesUpdated", {
      key: data.key,
      type: "update",
      attributes: data.attributes
    });
    return this;
  };
}
var NODE_ATTRIBUTES_METHODS = [
  {
    name: (element) => `get${element}Attribute`,
    attacher: attachNodeAttributeGetter
  },
  {
    name: (element) => `get${element}Attributes`,
    attacher: attachNodeAttributesGetter
  },
  {
    name: (element) => `has${element}Attribute`,
    attacher: attachNodeAttributeChecker
  },
  {
    name: (element) => `set${element}Attribute`,
    attacher: attachNodeAttributeSetter
  },
  {
    name: (element) => `update${element}Attribute`,
    attacher: attachNodeAttributeUpdater
  },
  {
    name: (element) => `remove${element}Attribute`,
    attacher: attachNodeAttributeRemover
  },
  {
    name: (element) => `replace${element}Attributes`,
    attacher: attachNodeAttributesReplacer
  },
  {
    name: (element) => `merge${element}Attributes`,
    attacher: attachNodeAttributesMerger
  },
  {
    name: (element) => `update${element}Attributes`,
    attacher: attachNodeAttributesUpdater
  }
];
function attachNodeAttributesMethods(Graph2) {
  NODE_ATTRIBUTES_METHODS.forEach(function({ name, attacher }) {
    attacher(Graph2, name("Node"), NODE);
    attacher(Graph2, name("Source"), SOURCE);
    attacher(Graph2, name("Target"), TARGET);
    attacher(Graph2, name("Opposite"), OPPOSITE);
  });
}
function attachEdgeAttributeGetter(Class, method, type) {
  Class.prototype[method] = function(element, name) {
    let data;
    if (this.type !== "mixed" && type !== "mixed" && type !== this.type)
      throw new UsageGraphError(
        `Graph.${method}: cannot find this type of edges in your ${this.type} graph.`
      );
    if (arguments.length > 2) {
      if (this.multi)
        throw new UsageGraphError(
          `Graph.${method}: cannot use a {source,target} combo when asking about an edge's attributes in a MultiGraph since we cannot infer the one you want information about.`
        );
      const source = "" + element;
      const target = "" + name;
      name = arguments[2];
      data = getMatchingEdge(this, source, target, type);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find an edge for the given path ("${source}" - "${target}").`
        );
    } else {
      if (type !== "mixed")
        throw new UsageGraphError(
          `Graph.${method}: calling this method with only a key (vs. a source and target) does not make sense since an edge with this key could have the other type.`
        );
      element = "" + element;
      data = this._edges.get(element);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find the "${element}" edge in the graph.`
        );
    }
    return data.attributes[name];
  };
}
function attachEdgeAttributesGetter(Class, method, type) {
  Class.prototype[method] = function(element) {
    let data;
    if (this.type !== "mixed" && type !== "mixed" && type !== this.type)
      throw new UsageGraphError(
        `Graph.${method}: cannot find this type of edges in your ${this.type} graph.`
      );
    if (arguments.length > 1) {
      if (this.multi)
        throw new UsageGraphError(
          `Graph.${method}: cannot use a {source,target} combo when asking about an edge's attributes in a MultiGraph since we cannot infer the one you want information about.`
        );
      const source = "" + element, target = "" + arguments[1];
      data = getMatchingEdge(this, source, target, type);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find an edge for the given path ("${source}" - "${target}").`
        );
    } else {
      if (type !== "mixed")
        throw new UsageGraphError(
          `Graph.${method}: calling this method with only a key (vs. a source and target) does not make sense since an edge with this key could have the other type.`
        );
      element = "" + element;
      data = this._edges.get(element);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find the "${element}" edge in the graph.`
        );
    }
    return data.attributes;
  };
}
function attachEdgeAttributeChecker(Class, method, type) {
  Class.prototype[method] = function(element, name) {
    let data;
    if (this.type !== "mixed" && type !== "mixed" && type !== this.type)
      throw new UsageGraphError(
        `Graph.${method}: cannot find this type of edges in your ${this.type} graph.`
      );
    if (arguments.length > 2) {
      if (this.multi)
        throw new UsageGraphError(
          `Graph.${method}: cannot use a {source,target} combo when asking about an edge's attributes in a MultiGraph since we cannot infer the one you want information about.`
        );
      const source = "" + element;
      const target = "" + name;
      name = arguments[2];
      data = getMatchingEdge(this, source, target, type);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find an edge for the given path ("${source}" - "${target}").`
        );
    } else {
      if (type !== "mixed")
        throw new UsageGraphError(
          `Graph.${method}: calling this method with only a key (vs. a source and target) does not make sense since an edge with this key could have the other type.`
        );
      element = "" + element;
      data = this._edges.get(element);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find the "${element}" edge in the graph.`
        );
    }
    return data.attributes.hasOwnProperty(name);
  };
}
function attachEdgeAttributeSetter(Class, method, type) {
  Class.prototype[method] = function(element, name, value) {
    let data;
    if (this.type !== "mixed" && type !== "mixed" && type !== this.type)
      throw new UsageGraphError(
        `Graph.${method}: cannot find this type of edges in your ${this.type} graph.`
      );
    if (arguments.length > 3) {
      if (this.multi)
        throw new UsageGraphError(
          `Graph.${method}: cannot use a {source,target} combo when asking about an edge's attributes in a MultiGraph since we cannot infer the one you want information about.`
        );
      const source = "" + element;
      const target = "" + name;
      name = arguments[2];
      value = arguments[3];
      data = getMatchingEdge(this, source, target, type);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find an edge for the given path ("${source}" - "${target}").`
        );
    } else {
      if (type !== "mixed")
        throw new UsageGraphError(
          `Graph.${method}: calling this method with only a key (vs. a source and target) does not make sense since an edge with this key could have the other type.`
        );
      element = "" + element;
      data = this._edges.get(element);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find the "${element}" edge in the graph.`
        );
    }
    data.attributes[name] = value;
    this.emit("edgeAttributesUpdated", {
      key: data.key,
      type: "set",
      attributes: data.attributes,
      name
    });
    return this;
  };
}
function attachEdgeAttributeUpdater(Class, method, type) {
  Class.prototype[method] = function(element, name, updater) {
    let data;
    if (this.type !== "mixed" && type !== "mixed" && type !== this.type)
      throw new UsageGraphError(
        `Graph.${method}: cannot find this type of edges in your ${this.type} graph.`
      );
    if (arguments.length > 3) {
      if (this.multi)
        throw new UsageGraphError(
          `Graph.${method}: cannot use a {source,target} combo when asking about an edge's attributes in a MultiGraph since we cannot infer the one you want information about.`
        );
      const source = "" + element;
      const target = "" + name;
      name = arguments[2];
      updater = arguments[3];
      data = getMatchingEdge(this, source, target, type);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find an edge for the given path ("${source}" - "${target}").`
        );
    } else {
      if (type !== "mixed")
        throw new UsageGraphError(
          `Graph.${method}: calling this method with only a key (vs. a source and target) does not make sense since an edge with this key could have the other type.`
        );
      element = "" + element;
      data = this._edges.get(element);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find the "${element}" edge in the graph.`
        );
    }
    if (typeof updater !== "function")
      throw new InvalidArgumentsGraphError(
        `Graph.${method}: updater should be a function.`
      );
    data.attributes[name] = updater(data.attributes[name]);
    this.emit("edgeAttributesUpdated", {
      key: data.key,
      type: "set",
      attributes: data.attributes,
      name
    });
    return this;
  };
}
function attachEdgeAttributeRemover(Class, method, type) {
  Class.prototype[method] = function(element, name) {
    let data;
    if (this.type !== "mixed" && type !== "mixed" && type !== this.type)
      throw new UsageGraphError(
        `Graph.${method}: cannot find this type of edges in your ${this.type} graph.`
      );
    if (arguments.length > 2) {
      if (this.multi)
        throw new UsageGraphError(
          `Graph.${method}: cannot use a {source,target} combo when asking about an edge's attributes in a MultiGraph since we cannot infer the one you want information about.`
        );
      const source = "" + element;
      const target = "" + name;
      name = arguments[2];
      data = getMatchingEdge(this, source, target, type);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find an edge for the given path ("${source}" - "${target}").`
        );
    } else {
      if (type !== "mixed")
        throw new UsageGraphError(
          `Graph.${method}: calling this method with only a key (vs. a source and target) does not make sense since an edge with this key could have the other type.`
        );
      element = "" + element;
      data = this._edges.get(element);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find the "${element}" edge in the graph.`
        );
    }
    delete data.attributes[name];
    this.emit("edgeAttributesUpdated", {
      key: data.key,
      type: "remove",
      attributes: data.attributes,
      name
    });
    return this;
  };
}
function attachEdgeAttributesReplacer(Class, method, type) {
  Class.prototype[method] = function(element, attributes) {
    let data;
    if (this.type !== "mixed" && type !== "mixed" && type !== this.type)
      throw new UsageGraphError(
        `Graph.${method}: cannot find this type of edges in your ${this.type} graph.`
      );
    if (arguments.length > 2) {
      if (this.multi)
        throw new UsageGraphError(
          `Graph.${method}: cannot use a {source,target} combo when asking about an edge's attributes in a MultiGraph since we cannot infer the one you want information about.`
        );
      const source = "" + element, target = "" + attributes;
      attributes = arguments[2];
      data = getMatchingEdge(this, source, target, type);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find an edge for the given path ("${source}" - "${target}").`
        );
    } else {
      if (type !== "mixed")
        throw new UsageGraphError(
          `Graph.${method}: calling this method with only a key (vs. a source and target) does not make sense since an edge with this key could have the other type.`
        );
      element = "" + element;
      data = this._edges.get(element);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find the "${element}" edge in the graph.`
        );
    }
    if (!isPlainObject(attributes))
      throw new InvalidArgumentsGraphError(
        `Graph.${method}: provided attributes are not a plain object.`
      );
    data.attributes = attributes;
    this.emit("edgeAttributesUpdated", {
      key: data.key,
      type: "replace",
      attributes: data.attributes
    });
    return this;
  };
}
function attachEdgeAttributesMerger(Class, method, type) {
  Class.prototype[method] = function(element, attributes) {
    let data;
    if (this.type !== "mixed" && type !== "mixed" && type !== this.type)
      throw new UsageGraphError(
        `Graph.${method}: cannot find this type of edges in your ${this.type} graph.`
      );
    if (arguments.length > 2) {
      if (this.multi)
        throw new UsageGraphError(
          `Graph.${method}: cannot use a {source,target} combo when asking about an edge's attributes in a MultiGraph since we cannot infer the one you want information about.`
        );
      const source = "" + element, target = "" + attributes;
      attributes = arguments[2];
      data = getMatchingEdge(this, source, target, type);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find an edge for the given path ("${source}" - "${target}").`
        );
    } else {
      if (type !== "mixed")
        throw new UsageGraphError(
          `Graph.${method}: calling this method with only a key (vs. a source and target) does not make sense since an edge with this key could have the other type.`
        );
      element = "" + element;
      data = this._edges.get(element);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find the "${element}" edge in the graph.`
        );
    }
    if (!isPlainObject(attributes))
      throw new InvalidArgumentsGraphError(
        `Graph.${method}: provided attributes are not a plain object.`
      );
    assign(data.attributes, attributes);
    this.emit("edgeAttributesUpdated", {
      key: data.key,
      type: "merge",
      attributes: data.attributes,
      data: attributes
    });
    return this;
  };
}
function attachEdgeAttributesUpdater(Class, method, type) {
  Class.prototype[method] = function(element, updater) {
    let data;
    if (this.type !== "mixed" && type !== "mixed" && type !== this.type)
      throw new UsageGraphError(
        `Graph.${method}: cannot find this type of edges in your ${this.type} graph.`
      );
    if (arguments.length > 2) {
      if (this.multi)
        throw new UsageGraphError(
          `Graph.${method}: cannot use a {source,target} combo when asking about an edge's attributes in a MultiGraph since we cannot infer the one you want information about.`
        );
      const source = "" + element, target = "" + updater;
      updater = arguments[2];
      data = getMatchingEdge(this, source, target, type);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find an edge for the given path ("${source}" - "${target}").`
        );
    } else {
      if (type !== "mixed")
        throw new UsageGraphError(
          `Graph.${method}: calling this method with only a key (vs. a source and target) does not make sense since an edge with this key could have the other type.`
        );
      element = "" + element;
      data = this._edges.get(element);
      if (!data)
        throw new NotFoundGraphError(
          `Graph.${method}: could not find the "${element}" edge in the graph.`
        );
    }
    if (typeof updater !== "function")
      throw new InvalidArgumentsGraphError(
        `Graph.${method}: provided updater is not a function.`
      );
    data.attributes = updater(data.attributes);
    this.emit("edgeAttributesUpdated", {
      key: data.key,
      type: "update",
      attributes: data.attributes
    });
    return this;
  };
}
var EDGE_ATTRIBUTES_METHODS = [
  {
    name: (element) => `get${element}Attribute`,
    attacher: attachEdgeAttributeGetter
  },
  {
    name: (element) => `get${element}Attributes`,
    attacher: attachEdgeAttributesGetter
  },
  {
    name: (element) => `has${element}Attribute`,
    attacher: attachEdgeAttributeChecker
  },
  {
    name: (element) => `set${element}Attribute`,
    attacher: attachEdgeAttributeSetter
  },
  {
    name: (element) => `update${element}Attribute`,
    attacher: attachEdgeAttributeUpdater
  },
  {
    name: (element) => `remove${element}Attribute`,
    attacher: attachEdgeAttributeRemover
  },
  {
    name: (element) => `replace${element}Attributes`,
    attacher: attachEdgeAttributesReplacer
  },
  {
    name: (element) => `merge${element}Attributes`,
    attacher: attachEdgeAttributesMerger
  },
  {
    name: (element) => `update${element}Attributes`,
    attacher: attachEdgeAttributesUpdater
  }
];
function attachEdgeAttributesMethods(Graph2) {
  EDGE_ATTRIBUTES_METHODS.forEach(function({ name, attacher }) {
    attacher(Graph2, name("Edge"), "mixed");
    attacher(Graph2, name("DirectedEdge"), "directed");
    attacher(Graph2, name("UndirectedEdge"), "undirected");
  });
}
var EDGES_ITERATION = [
  {
    name: "edges",
    type: "mixed"
  },
  {
    name: "inEdges",
    type: "directed",
    direction: "in"
  },
  {
    name: "outEdges",
    type: "directed",
    direction: "out"
  },
  {
    name: "inboundEdges",
    type: "mixed",
    direction: "in"
  },
  {
    name: "outboundEdges",
    type: "mixed",
    direction: "out"
  },
  {
    name: "directedEdges",
    type: "directed"
  },
  {
    name: "undirectedEdges",
    type: "undirected"
  }
];
function forEachSimple(breakable, object, callback, avoid) {
  let shouldBreak = false;
  for (const k in object) {
    if (k === avoid) continue;
    const edgeData = object[k];
    shouldBreak = callback(
      edgeData.key,
      edgeData.attributes,
      edgeData.source.key,
      edgeData.target.key,
      edgeData.source.attributes,
      edgeData.target.attributes,
      edgeData.undirected
    );
    if (breakable && shouldBreak) return edgeData.key;
  }
  return;
}
function forEachMulti(breakable, object, callback, avoid) {
  let edgeData, source, target;
  let shouldBreak = false;
  for (const k in object) {
    if (k === avoid) continue;
    edgeData = object[k];
    do {
      source = edgeData.source;
      target = edgeData.target;
      shouldBreak = callback(
        edgeData.key,
        edgeData.attributes,
        source.key,
        target.key,
        source.attributes,
        target.attributes,
        edgeData.undirected
      );
      if (breakable && shouldBreak) return edgeData.key;
      edgeData = edgeData.next;
    } while (edgeData !== void 0);
  }
  return;
}
function createIterator(object, avoid) {
  const keys = Object.keys(object);
  const l = keys.length;
  let edgeData;
  let i = 0;
  return {
    [Symbol.iterator]() {
      return this;
    },
    next() {
      do {
        if (!edgeData) {
          if (i >= l) return { done: true };
          const k = keys[i++];
          if (k === avoid) {
            edgeData = void 0;
            continue;
          }
          edgeData = object[k];
        } else {
          edgeData = edgeData.next;
        }
      } while (!edgeData);
      return {
        done: false,
        value: {
          edge: edgeData.key,
          attributes: edgeData.attributes,
          source: edgeData.source.key,
          target: edgeData.target.key,
          sourceAttributes: edgeData.source.attributes,
          targetAttributes: edgeData.target.attributes,
          undirected: edgeData.undirected
        }
      };
    }
  };
}
function forEachForKeySimple(breakable, object, k, callback) {
  const edgeData = object[k];
  if (!edgeData) return;
  const sourceData = edgeData.source;
  const targetData = edgeData.target;
  if (callback(
    edgeData.key,
    edgeData.attributes,
    sourceData.key,
    targetData.key,
    sourceData.attributes,
    targetData.attributes,
    edgeData.undirected
  ) && breakable)
    return edgeData.key;
}
function forEachForKeyMulti(breakable, object, k, callback) {
  let edgeData = object[k];
  if (!edgeData) return;
  let shouldBreak = false;
  do {
    shouldBreak = callback(
      edgeData.key,
      edgeData.attributes,
      edgeData.source.key,
      edgeData.target.key,
      edgeData.source.attributes,
      edgeData.target.attributes,
      edgeData.undirected
    );
    if (breakable && shouldBreak) return edgeData.key;
    edgeData = edgeData.next;
  } while (edgeData !== void 0);
  return;
}
function createIteratorForKey(object, k) {
  let edgeData = object[k];
  if (edgeData.next !== void 0) {
    return {
      [Symbol.iterator]() {
        return this;
      },
      next() {
        if (!edgeData) return { done: true };
        const value = {
          edge: edgeData.key,
          attributes: edgeData.attributes,
          source: edgeData.source.key,
          target: edgeData.target.key,
          sourceAttributes: edgeData.source.attributes,
          targetAttributes: edgeData.target.attributes,
          undirected: edgeData.undirected
        };
        edgeData = edgeData.next;
        return {
          done: false,
          value
        };
      }
    };
  }
  let done = false;
  return {
    [Symbol.iterator]() {
      return this;
    },
    next() {
      if (done === true) return { done: true };
      done = true;
      return {
        done: false,
        value: {
          edge: edgeData.key,
          attributes: edgeData.attributes,
          source: edgeData.source.key,
          target: edgeData.target.key,
          sourceAttributes: edgeData.source.attributes,
          targetAttributes: edgeData.target.attributes,
          undirected: edgeData.undirected
        }
      };
    }
  };
}
function createEdgeArray(graph, type) {
  if (graph.size === 0) return [];
  if (type === "mixed" || type === graph.type) {
    return Array.from(graph._edges.keys());
  }
  const size = type === "undirected" ? graph.undirectedSize : graph.directedSize;
  const list = new Array(size), mask = type === "undirected";
  const iterator = graph._edges.values();
  let i = 0;
  let step, data;
  while (step = iterator.next(), step.done !== true) {
    data = step.value;
    if (data.undirected === mask) list[i++] = data.key;
  }
  return list;
}
function forEachEdge(breakable, graph, type, callback) {
  if (graph.size === 0) return;
  const shouldFilter = type !== "mixed" && type !== graph.type;
  const mask = type === "undirected";
  let step, data;
  let shouldBreak = false;
  const iterator = graph._edges.values();
  while (step = iterator.next(), step.done !== true) {
    data = step.value;
    if (shouldFilter && data.undirected !== mask) continue;
    const { key, attributes, source, target } = data;
    shouldBreak = callback(
      key,
      attributes,
      source.key,
      target.key,
      source.attributes,
      target.attributes,
      data.undirected
    );
    if (breakable && shouldBreak) return key;
  }
  return;
}
function createEdgeIterator(graph, type) {
  if (graph.size === 0) return emptyIterator();
  const shouldFilter = type !== "mixed" && type !== graph.type;
  const mask = type === "undirected";
  const iterator = graph._edges.values();
  return {
    [Symbol.iterator]() {
      return this;
    },
    next() {
      let step, data;
      while (true) {
        step = iterator.next();
        if (step.done) return step;
        data = step.value;
        if (shouldFilter && data.undirected !== mask) continue;
        break;
      }
      const value = {
        edge: data.key,
        attributes: data.attributes,
        source: data.source.key,
        target: data.target.key,
        sourceAttributes: data.source.attributes,
        targetAttributes: data.target.attributes,
        undirected: data.undirected
      };
      return { value, done: false };
    }
  };
}
function forEachEdgeForNode(breakable, multi, type, direction, nodeData, callback) {
  const fn = multi ? forEachMulti : forEachSimple;
  let found;
  if (type !== "undirected") {
    if (direction !== "out") {
      found = fn(breakable, nodeData.in, callback);
      if (breakable && found) return found;
    }
    if (direction !== "in") {
      found = fn(
        breakable,
        nodeData.out,
        callback,
        !direction ? nodeData.key : void 0
      );
      if (breakable && found) return found;
    }
  }
  if (type !== "directed") {
    found = fn(breakable, nodeData.undirected, callback);
    if (breakable && found) return found;
  }
  return;
}
function createEdgeArrayForNode(multi, type, direction, nodeData) {
  const edges = [];
  forEachEdgeForNode(false, multi, type, direction, nodeData, function(key) {
    edges.push(key);
  });
  return edges;
}
function createEdgeIteratorForNode(type, direction, nodeData) {
  let iterator = emptyIterator();
  if (type !== "undirected") {
    if (direction !== "out" && typeof nodeData.in !== "undefined")
      iterator = chain(iterator, createIterator(nodeData.in));
    if (direction !== "in" && typeof nodeData.out !== "undefined")
      iterator = chain(
        iterator,
        createIterator(nodeData.out, !direction ? nodeData.key : void 0)
      );
  }
  if (type !== "directed" && typeof nodeData.undirected !== "undefined") {
    iterator = chain(iterator, createIterator(nodeData.undirected));
  }
  return iterator;
}
function forEachEdgeForPath(breakable, type, multi, direction, sourceData, target, callback) {
  const fn = multi ? forEachForKeyMulti : forEachForKeySimple;
  let found;
  if (type !== "undirected") {
    if (typeof sourceData.in !== "undefined" && direction !== "out") {
      found = fn(breakable, sourceData.in, target, callback);
      if (breakable && found) return found;
    }
    if (typeof sourceData.out !== "undefined" && direction !== "in" && (direction || sourceData.key !== target)) {
      found = fn(breakable, sourceData.out, target, callback);
      if (breakable && found) return found;
    }
  }
  if (type !== "directed") {
    if (typeof sourceData.undirected !== "undefined") {
      found = fn(breakable, sourceData.undirected, target, callback);
      if (breakable && found) return found;
    }
  }
  return;
}
function createEdgeArrayForPath(type, multi, direction, sourceData, target) {
  const edges = [];
  forEachEdgeForPath(
    false,
    type,
    multi,
    direction,
    sourceData,
    target,
    function(key) {
      edges.push(key);
    }
  );
  return edges;
}
function createEdgeIteratorForPath(type, direction, sourceData, target) {
  let iterator = emptyIterator();
  if (type !== "undirected") {
    if (typeof sourceData.in !== "undefined" && direction !== "out" && target in sourceData.in)
      iterator = chain(iterator, createIteratorForKey(sourceData.in, target));
    if (typeof sourceData.out !== "undefined" && direction !== "in" && target in sourceData.out && (direction || sourceData.key !== target))
      iterator = chain(iterator, createIteratorForKey(sourceData.out, target));
  }
  if (type !== "directed") {
    if (typeof sourceData.undirected !== "undefined" && target in sourceData.undirected)
      iterator = chain(
        iterator,
        createIteratorForKey(sourceData.undirected, target)
      );
  }
  return iterator;
}
function attachEdgeArrayCreator(Class, description) {
  const { name, type, direction } = description;
  Class.prototype[name] = function(source, target) {
    if (type !== "mixed" && this.type !== "mixed" && type !== this.type)
      return [];
    if (!arguments.length) return createEdgeArray(this, type);
    if (arguments.length === 1) {
      source = "" + source;
      const nodeData = this._nodes.get(source);
      if (typeof nodeData === "undefined")
        throw new NotFoundGraphError(
          `Graph.${name}: could not find the "${source}" node in the graph.`
        );
      return createEdgeArrayForNode(
        this.multi,
        type === "mixed" ? this.type : type,
        direction,
        nodeData
      );
    }
    if (arguments.length === 2) {
      source = "" + source;
      target = "" + target;
      const sourceData = this._nodes.get(source);
      if (!sourceData)
        throw new NotFoundGraphError(
          `Graph.${name}:  could not find the "${source}" source node in the graph.`
        );
      if (!this._nodes.has(target))
        throw new NotFoundGraphError(
          `Graph.${name}:  could not find the "${target}" target node in the graph.`
        );
      return createEdgeArrayForPath(
        type,
        this.multi,
        direction,
        sourceData,
        target
      );
    }
    throw new InvalidArgumentsGraphError(
      `Graph.${name}: too many arguments (expecting 0, 1 or 2 and got ${arguments.length}).`
    );
  };
}
function attachForEachEdge(Class, description) {
  const { name, type, direction } = description;
  const forEachName = "forEach" + name[0].toUpperCase() + name.slice(1, -1);
  Class.prototype[forEachName] = function(source, target, callback) {
    if (type !== "mixed" && this.type !== "mixed" && type !== this.type) return;
    if (arguments.length === 1) {
      callback = source;
      return forEachEdge(false, this, type, callback);
    }
    if (arguments.length === 2) {
      source = "" + source;
      callback = target;
      const nodeData = this._nodes.get(source);
      if (typeof nodeData === "undefined")
        throw new NotFoundGraphError(
          `Graph.${forEachName}: could not find the "${source}" node in the graph.`
        );
      return forEachEdgeForNode(
        false,
        this.multi,
        type === "mixed" ? this.type : type,
        direction,
        nodeData,
        callback
      );
    }
    if (arguments.length === 3) {
      source = "" + source;
      target = "" + target;
      const sourceData = this._nodes.get(source);
      if (!sourceData)
        throw new NotFoundGraphError(
          `Graph.${forEachName}:  could not find the "${source}" source node in the graph.`
        );
      if (!this._nodes.has(target))
        throw new NotFoundGraphError(
          `Graph.${forEachName}:  could not find the "${target}" target node in the graph.`
        );
      return forEachEdgeForPath(
        false,
        type,
        this.multi,
        direction,
        sourceData,
        target,
        callback
      );
    }
    throw new InvalidArgumentsGraphError(
      `Graph.${forEachName}: too many arguments (expecting 1, 2 or 3 and got ${arguments.length}).`
    );
  };
  const mapName = "map" + name[0].toUpperCase() + name.slice(1);
  Class.prototype[mapName] = function() {
    const args = Array.prototype.slice.call(arguments);
    const callback = args.pop();
    let result;
    if (args.length === 0) {
      let length = 0;
      if (type !== "directed") length += this.undirectedSize;
      if (type !== "undirected") length += this.directedSize;
      result = new Array(length);
      let i = 0;
      args.push((e, ea, s, t, sa, ta, u) => {
        result[i++] = callback(e, ea, s, t, sa, ta, u);
      });
    } else {
      result = [];
      args.push((e, ea, s, t, sa, ta, u) => {
        result.push(callback(e, ea, s, t, sa, ta, u));
      });
    }
    this[forEachName].apply(this, args);
    return result;
  };
  const filterName = "filter" + name[0].toUpperCase() + name.slice(1);
  Class.prototype[filterName] = function() {
    const args = Array.prototype.slice.call(arguments);
    const callback = args.pop();
    const result = [];
    args.push((e, ea, s, t, sa, ta, u) => {
      if (callback(e, ea, s, t, sa, ta, u)) result.push(e);
    });
    this[forEachName].apply(this, args);
    return result;
  };
  const reduceName = "reduce" + name[0].toUpperCase() + name.slice(1);
  Class.prototype[reduceName] = function() {
    let args = Array.prototype.slice.call(arguments);
    if (args.length < 2 || args.length > 4) {
      throw new InvalidArgumentsGraphError(
        `Graph.${reduceName}: invalid number of arguments (expecting 2, 3 or 4 and got ${args.length}).`
      );
    }
    if (typeof args[args.length - 1] === "function" && typeof args[args.length - 2] !== "function") {
      throw new InvalidArgumentsGraphError(
        `Graph.${reduceName}: missing initial value. You must provide it because the callback takes more than one argument and we cannot infer the initial value from the first iteration, as you could with a simple array.`
      );
    }
    let callback;
    let initialValue;
    if (args.length === 2) {
      callback = args[0];
      initialValue = args[1];
      args = [];
    } else if (args.length === 3) {
      callback = args[1];
      initialValue = args[2];
      args = [args[0]];
    } else if (args.length === 4) {
      callback = args[2];
      initialValue = args[3];
      args = [args[0], args[1]];
    }
    let accumulator = initialValue;
    args.push((e, ea, s, t, sa, ta, u) => {
      accumulator = callback(accumulator, e, ea, s, t, sa, ta, u);
    });
    this[forEachName].apply(this, args);
    return accumulator;
  };
}
function attachFindEdge(Class, description) {
  const { name, type, direction } = description;
  const findEdgeName = "find" + name[0].toUpperCase() + name.slice(1, -1);
  Class.prototype[findEdgeName] = function(source, target, callback) {
    if (type !== "mixed" && this.type !== "mixed" && type !== this.type)
      return false;
    if (arguments.length === 1) {
      callback = source;
      return forEachEdge(true, this, type, callback);
    }
    if (arguments.length === 2) {
      source = "" + source;
      callback = target;
      const nodeData = this._nodes.get(source);
      if (typeof nodeData === "undefined")
        throw new NotFoundGraphError(
          `Graph.${findEdgeName}: could not find the "${source}" node in the graph.`
        );
      return forEachEdgeForNode(
        true,
        this.multi,
        type === "mixed" ? this.type : type,
        direction,
        nodeData,
        callback
      );
    }
    if (arguments.length === 3) {
      source = "" + source;
      target = "" + target;
      const sourceData = this._nodes.get(source);
      if (!sourceData)
        throw new NotFoundGraphError(
          `Graph.${findEdgeName}:  could not find the "${source}" source node in the graph.`
        );
      if (!this._nodes.has(target))
        throw new NotFoundGraphError(
          `Graph.${findEdgeName}:  could not find the "${target}" target node in the graph.`
        );
      return forEachEdgeForPath(
        true,
        type,
        this.multi,
        direction,
        sourceData,
        target,
        callback
      );
    }
    throw new InvalidArgumentsGraphError(
      `Graph.${findEdgeName}: too many arguments (expecting 1, 2 or 3 and got ${arguments.length}).`
    );
  };
  const someName = "some" + name[0].toUpperCase() + name.slice(1, -1);
  Class.prototype[someName] = function() {
    const args = Array.prototype.slice.call(arguments);
    const callback = args.pop();
    args.push((e, ea, s, t, sa, ta, u) => {
      return callback(e, ea, s, t, sa, ta, u);
    });
    const found = this[findEdgeName].apply(this, args);
    if (found) return true;
    return false;
  };
  const everyName = "every" + name[0].toUpperCase() + name.slice(1, -1);
  Class.prototype[everyName] = function() {
    const args = Array.prototype.slice.call(arguments);
    const callback = args.pop();
    args.push((e, ea, s, t, sa, ta, u) => {
      return !callback(e, ea, s, t, sa, ta, u);
    });
    const found = this[findEdgeName].apply(this, args);
    if (found) return false;
    return true;
  };
}
function attachEdgeIteratorCreator(Class, description) {
  const { name: originalName, type, direction } = description;
  const name = originalName.slice(0, -1) + "Entries";
  Class.prototype[name] = function(source, target) {
    if (type !== "mixed" && this.type !== "mixed" && type !== this.type)
      return emptyIterator();
    if (!arguments.length) return createEdgeIterator(this, type);
    if (arguments.length === 1) {
      source = "" + source;
      const sourceData = this._nodes.get(source);
      if (!sourceData)
        throw new NotFoundGraphError(
          `Graph.${name}: could not find the "${source}" node in the graph.`
        );
      return createEdgeIteratorForNode(type, direction, sourceData);
    }
    if (arguments.length === 2) {
      source = "" + source;
      target = "" + target;
      const sourceData = this._nodes.get(source);
      if (!sourceData)
        throw new NotFoundGraphError(
          `Graph.${name}:  could not find the "${source}" source node in the graph.`
        );
      if (!this._nodes.has(target))
        throw new NotFoundGraphError(
          `Graph.${name}:  could not find the "${target}" target node in the graph.`
        );
      return createEdgeIteratorForPath(type, direction, sourceData, target);
    }
    throw new InvalidArgumentsGraphError(
      `Graph.${name}: too many arguments (expecting 0, 1 or 2 and got ${arguments.length}).`
    );
  };
}
function attachEdgeIterationMethods(Graph2) {
  EDGES_ITERATION.forEach((description) => {
    attachEdgeArrayCreator(Graph2, description);
    attachForEachEdge(Graph2, description);
    attachFindEdge(Graph2, description);
    attachEdgeIteratorCreator(Graph2, description);
  });
}
var NEIGHBORS_ITERATION = [
  {
    name: "neighbors",
    type: "mixed"
  },
  {
    name: "inNeighbors",
    type: "directed",
    direction: "in"
  },
  {
    name: "outNeighbors",
    type: "directed",
    direction: "out"
  },
  {
    name: "inboundNeighbors",
    type: "mixed",
    direction: "in"
  },
  {
    name: "outboundNeighbors",
    type: "mixed",
    direction: "out"
  },
  {
    name: "directedNeighbors",
    type: "directed"
  },
  {
    name: "undirectedNeighbors",
    type: "undirected"
  }
];
function CompositeSetWrapper() {
  this.A = null;
  this.B = null;
}
CompositeSetWrapper.prototype.wrap = function(set) {
  if (this.A === null) this.A = set;
  else if (this.B === null) this.B = set;
};
CompositeSetWrapper.prototype.has = function(key) {
  if (this.A !== null && key in this.A) return true;
  if (this.B !== null && key in this.B) return true;
  return false;
};
function forEachInObjectOnce(breakable, visited, nodeData, object, callback) {
  for (const k in object) {
    const edgeData = object[k];
    const sourceData = edgeData.source;
    const targetData = edgeData.target;
    const neighborData = sourceData === nodeData ? targetData : sourceData;
    if (visited && visited.has(neighborData.key)) continue;
    const shouldBreak = callback(neighborData.key, neighborData.attributes);
    if (breakable && shouldBreak) return neighborData.key;
  }
  return;
}
function forEachNeighbor(breakable, type, direction, nodeData, callback) {
  if (type !== "mixed") {
    if (type === "undirected")
      return forEachInObjectOnce(
        breakable,
        null,
        nodeData,
        nodeData.undirected,
        callback
      );
    if (typeof direction === "string")
      return forEachInObjectOnce(
        breakable,
        null,
        nodeData,
        nodeData[direction],
        callback
      );
  }
  const visited = new CompositeSetWrapper();
  let found;
  if (type !== "undirected") {
    if (direction !== "out") {
      found = forEachInObjectOnce(
        breakable,
        null,
        nodeData,
        nodeData.in,
        callback
      );
      if (breakable && found) return found;
      visited.wrap(nodeData.in);
    }
    if (direction !== "in") {
      found = forEachInObjectOnce(
        breakable,
        visited,
        nodeData,
        nodeData.out,
        callback
      );
      if (breakable && found) return found;
      visited.wrap(nodeData.out);
    }
  }
  if (type !== "directed") {
    found = forEachInObjectOnce(
      breakable,
      visited,
      nodeData,
      nodeData.undirected,
      callback
    );
    if (breakable && found) return found;
  }
  return;
}
function createNeighborArrayForNode(type, direction, nodeData) {
  if (type !== "mixed") {
    if (type === "undirected") return Object.keys(nodeData.undirected);
    if (typeof direction === "string") return Object.keys(nodeData[direction]);
  }
  const neighbors = [];
  forEachNeighbor(false, type, direction, nodeData, function(key) {
    neighbors.push(key);
  });
  return neighbors;
}
function createDedupedObjectIterator(visited, nodeData, object) {
  const keys = Object.keys(object);
  const l = keys.length;
  let i = 0;
  return {
    [Symbol.iterator]() {
      return this;
    },
    next() {
      let neighborData = null;
      do {
        if (i >= l) {
          if (visited) visited.wrap(object);
          return { done: true };
        }
        const edgeData = object[keys[i++]];
        const sourceData = edgeData.source;
        const targetData = edgeData.target;
        neighborData = sourceData === nodeData ? targetData : sourceData;
        if (visited && visited.has(neighborData.key)) {
          neighborData = null;
          continue;
        }
      } while (neighborData === null);
      return {
        done: false,
        value: { neighbor: neighborData.key, attributes: neighborData.attributes }
      };
    }
  };
}
function createNeighborIterator(type, direction, nodeData) {
  if (type !== "mixed") {
    if (type === "undirected")
      return createDedupedObjectIterator(null, nodeData, nodeData.undirected);
    if (typeof direction === "string")
      return createDedupedObjectIterator(null, nodeData, nodeData[direction]);
  }
  let iterator = emptyIterator();
  const visited = new CompositeSetWrapper();
  if (type !== "undirected") {
    if (direction !== "out") {
      iterator = chain(
        iterator,
        createDedupedObjectIterator(visited, nodeData, nodeData.in)
      );
    }
    if (direction !== "in") {
      iterator = chain(
        iterator,
        createDedupedObjectIterator(visited, nodeData, nodeData.out)
      );
    }
  }
  if (type !== "directed") {
    iterator = chain(
      iterator,
      createDedupedObjectIterator(visited, nodeData, nodeData.undirected)
    );
  }
  return iterator;
}
function attachNeighborArrayCreator(Class, description) {
  const { name, type, direction } = description;
  Class.prototype[name] = function(node) {
    if (type !== "mixed" && this.type !== "mixed" && type !== this.type)
      return [];
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (typeof nodeData === "undefined")
      throw new NotFoundGraphError(
        `Graph.${name}: could not find the "${node}" node in the graph.`
      );
    return createNeighborArrayForNode(
      type === "mixed" ? this.type : type,
      direction,
      nodeData
    );
  };
}
function attachForEachNeighbor(Class, description) {
  const { name, type, direction } = description;
  const forEachName = "forEach" + name[0].toUpperCase() + name.slice(1, -1);
  Class.prototype[forEachName] = function(node, callback) {
    if (type !== "mixed" && this.type !== "mixed" && type !== this.type) return;
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (typeof nodeData === "undefined")
      throw new NotFoundGraphError(
        `Graph.${forEachName}: could not find the "${node}" node in the graph.`
      );
    forEachNeighbor(
      false,
      type === "mixed" ? this.type : type,
      direction,
      nodeData,
      callback
    );
  };
  const mapName = "map" + name[0].toUpperCase() + name.slice(1);
  Class.prototype[mapName] = function(node, callback) {
    const result = [];
    this[forEachName](node, (n, a) => {
      result.push(callback(n, a));
    });
    return result;
  };
  const filterName = "filter" + name[0].toUpperCase() + name.slice(1);
  Class.prototype[filterName] = function(node, callback) {
    const result = [];
    this[forEachName](node, (n, a) => {
      if (callback(n, a)) result.push(n);
    });
    return result;
  };
  const reduceName = "reduce" + name[0].toUpperCase() + name.slice(1);
  Class.prototype[reduceName] = function(node, callback, initialValue) {
    if (arguments.length < 3)
      throw new InvalidArgumentsGraphError(
        `Graph.${reduceName}: missing initial value. You must provide it because the callback takes more than one argument and we cannot infer the initial value from the first iteration, as you could with a simple array.`
      );
    let accumulator = initialValue;
    this[forEachName](node, (n, a) => {
      accumulator = callback(accumulator, n, a);
    });
    return accumulator;
  };
}
function attachFindNeighbor(Class, description) {
  const { name, type, direction } = description;
  const capitalizedSingular = name[0].toUpperCase() + name.slice(1, -1);
  const findName = "find" + capitalizedSingular;
  Class.prototype[findName] = function(node, callback) {
    if (type !== "mixed" && this.type !== "mixed" && type !== this.type) return;
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (typeof nodeData === "undefined")
      throw new NotFoundGraphError(
        `Graph.${findName}: could not find the "${node}" node in the graph.`
      );
    return forEachNeighbor(
      true,
      type === "mixed" ? this.type : type,
      direction,
      nodeData,
      callback
    );
  };
  const someName = "some" + capitalizedSingular;
  Class.prototype[someName] = function(node, callback) {
    const found = this[findName](node, callback);
    if (found) return true;
    return false;
  };
  const everyName = "every" + capitalizedSingular;
  Class.prototype[everyName] = function(node, callback) {
    const found = this[findName](node, (n, a) => {
      return !callback(n, a);
    });
    if (found) return false;
    return true;
  };
}
function attachNeighborIteratorCreator(Class, description) {
  const { name, type, direction } = description;
  const iteratorName = name.slice(0, -1) + "Entries";
  Class.prototype[iteratorName] = function(node) {
    if (type !== "mixed" && this.type !== "mixed" && type !== this.type)
      return emptyIterator();
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (typeof nodeData === "undefined")
      throw new NotFoundGraphError(
        `Graph.${iteratorName}: could not find the "${node}" node in the graph.`
      );
    return createNeighborIterator(
      type === "mixed" ? this.type : type,
      direction,
      nodeData
    );
  };
}
function attachNeighborIterationMethods(Graph2) {
  NEIGHBORS_ITERATION.forEach((description) => {
    attachNeighborArrayCreator(Graph2, description);
    attachForEachNeighbor(Graph2, description);
    attachFindNeighbor(Graph2, description);
    attachNeighborIteratorCreator(Graph2, description);
  });
}
function forEachAdjacency(breakable, assymetric, disconnectedNodes, graph, callback) {
  const iterator = graph._nodes.values();
  const type = graph.type;
  let step, sourceData, neighbor, adj, edgeData, targetData, shouldBreak;
  while (step = iterator.next(), step.done !== true) {
    let hasEdges = false;
    sourceData = step.value;
    if (type !== "undirected") {
      adj = sourceData.out;
      for (neighbor in adj) {
        edgeData = adj[neighbor];
        do {
          targetData = edgeData.target;
          hasEdges = true;
          shouldBreak = callback(
            sourceData.key,
            targetData.key,
            sourceData.attributes,
            targetData.attributes,
            edgeData.key,
            edgeData.attributes,
            edgeData.undirected
          );
          if (breakable && shouldBreak) return edgeData;
          edgeData = edgeData.next;
        } while (edgeData);
      }
    }
    if (type !== "directed") {
      adj = sourceData.undirected;
      for (neighbor in adj) {
        if (assymetric && sourceData.key > neighbor) continue;
        edgeData = adj[neighbor];
        do {
          targetData = edgeData.target;
          if (targetData.key !== neighbor) targetData = edgeData.source;
          hasEdges = true;
          shouldBreak = callback(
            sourceData.key,
            targetData.key,
            sourceData.attributes,
            targetData.attributes,
            edgeData.key,
            edgeData.attributes,
            edgeData.undirected
          );
          if (breakable && shouldBreak) return edgeData;
          edgeData = edgeData.next;
        } while (edgeData);
      }
    }
    if (disconnectedNodes && !hasEdges) {
      shouldBreak = callback(
        sourceData.key,
        null,
        sourceData.attributes,
        null,
        null,
        null,
        null
      );
      if (breakable && shouldBreak) return null;
    }
  }
  return;
}
function serializeNode(key, data) {
  const serialized = { key };
  if (!isEmpty(data.attributes))
    serialized.attributes = assign({}, data.attributes);
  return serialized;
}
function serializeEdge(type, key, data) {
  const serialized = {
    key,
    source: data.source.key,
    target: data.target.key
  };
  if (!isEmpty(data.attributes))
    serialized.attributes = assign({}, data.attributes);
  if (type === "mixed" && data.undirected) serialized.undirected = true;
  return serialized;
}
function validateSerializedNode(value) {
  if (!isPlainObject(value))
    throw new InvalidArgumentsGraphError(
      'Graph.import: invalid serialized node. A serialized node should be a plain object with at least a "key" property.'
    );
  if (!("key" in value))
    throw new InvalidArgumentsGraphError(
      "Graph.import: serialized node is missing its key."
    );
  if ("attributes" in value && (!isPlainObject(value.attributes) || value.attributes === null))
    throw new InvalidArgumentsGraphError(
      "Graph.import: invalid attributes. Attributes should be a plain object, null or omitted."
    );
}
function validateSerializedEdge(value) {
  if (!isPlainObject(value))
    throw new InvalidArgumentsGraphError(
      'Graph.import: invalid serialized edge. A serialized edge should be a plain object with at least a "source" & "target" property.'
    );
  if (!("source" in value))
    throw new InvalidArgumentsGraphError(
      "Graph.import: serialized edge is missing its source."
    );
  if (!("target" in value))
    throw new InvalidArgumentsGraphError(
      "Graph.import: serialized edge is missing its target."
    );
  if ("attributes" in value && (!isPlainObject(value.attributes) || value.attributes === null))
    throw new InvalidArgumentsGraphError(
      "Graph.import: invalid attributes. Attributes should be a plain object, null or omitted."
    );
  if ("undirected" in value && typeof value.undirected !== "boolean")
    throw new InvalidArgumentsGraphError(
      "Graph.import: invalid undirectedness information. Undirected should be boolean or omitted."
    );
}
var INSTANCE_ID = incrementalIdStartingFromRandomByte();
var TYPES = /* @__PURE__ */ new Set(["directed", "undirected", "mixed"]);
var EMITTER_PROPS = /* @__PURE__ */ new Set([
  "domain",
  "_events",
  "_eventsCount",
  "_maxListeners"
]);
var EDGE_ADD_METHODS = [
  {
    name: (verb) => `${verb}Edge`,
    generateKey: true
  },
  {
    name: (verb) => `${verb}DirectedEdge`,
    generateKey: true,
    type: "directed"
  },
  {
    name: (verb) => `${verb}UndirectedEdge`,
    generateKey: true,
    type: "undirected"
  },
  {
    name: (verb) => `${verb}EdgeWithKey`
  },
  {
    name: (verb) => `${verb}DirectedEdgeWithKey`,
    type: "directed"
  },
  {
    name: (verb) => `${verb}UndirectedEdgeWithKey`,
    type: "undirected"
  }
];
var DEFAULTS = {
  allowSelfLoops: true,
  multi: false,
  type: "mixed"
};
function addNode(graph, node, attributes) {
  if (attributes && !isPlainObject(attributes))
    throw new InvalidArgumentsGraphError(
      `Graph.addNode: invalid attributes. Expecting an object but got "${attributes}"`
    );
  node = "" + node;
  attributes = attributes || {};
  if (graph._nodes.has(node))
    throw new UsageGraphError(
      `Graph.addNode: the "${node}" node already exist in the graph.`
    );
  const data = new graph.NodeDataClass(node, attributes);
  graph._nodes.set(node, data);
  graph.emit("nodeAdded", {
    key: node,
    attributes
  });
  return data;
}
function unsafeAddNode(graph, node, attributes) {
  const data = new graph.NodeDataClass(node, attributes);
  graph._nodes.set(node, data);
  graph.emit("nodeAdded", {
    key: node,
    attributes
  });
  return data;
}
function addEdge(graph, name, mustGenerateKey, undirected, edge, source, target, attributes) {
  if (!undirected && graph.type === "undirected")
    throw new UsageGraphError(
      `Graph.${name}: you cannot add a directed edge to an undirected graph. Use the #.addEdge or #.addUndirectedEdge instead.`
    );
  if (undirected && graph.type === "directed")
    throw new UsageGraphError(
      `Graph.${name}: you cannot add an undirected edge to a directed graph. Use the #.addEdge or #.addDirectedEdge instead.`
    );
  if (attributes && !isPlainObject(attributes))
    throw new InvalidArgumentsGraphError(
      `Graph.${name}: invalid attributes. Expecting an object but got "${attributes}"`
    );
  source = "" + source;
  target = "" + target;
  attributes = attributes || {};
  if (!graph.allowSelfLoops && source === target)
    throw new UsageGraphError(
      `Graph.${name}: source & target are the same ("${source}"), thus creating a loop explicitly forbidden by this graph 'allowSelfLoops' option set to false.`
    );
  const sourceData = graph._nodes.get(source), targetData = graph._nodes.get(target);
  if (!sourceData)
    throw new NotFoundGraphError(
      `Graph.${name}: source node "${source}" not found.`
    );
  if (!targetData)
    throw new NotFoundGraphError(
      `Graph.${name}: target node "${target}" not found.`
    );
  const eventData = {
    key: null,
    undirected,
    source,
    target,
    attributes
  };
  if (mustGenerateKey) {
    edge = graph._edgeKeyGenerator();
  } else {
    edge = "" + edge;
    if (graph._edges.has(edge))
      throw new UsageGraphError(
        `Graph.${name}: the "${edge}" edge already exists in the graph.`
      );
  }
  if (!graph.multi && (undirected ? typeof sourceData.undirected[target] !== "undefined" : typeof sourceData.out[target] !== "undefined")) {
    throw new UsageGraphError(
      `Graph.${name}: an edge linking "${source}" to "${target}" already exists. If you really want to add multiple edges linking those nodes, you should create a multi graph by using the 'multi' option.`
    );
  }
  const edgeData = new EdgeData(
    undirected,
    edge,
    sourceData,
    targetData,
    attributes
  );
  graph._edges.set(edge, edgeData);
  const isSelfLoop = source === target;
  if (undirected) {
    sourceData.undirectedDegree++;
    targetData.undirectedDegree++;
    if (isSelfLoop) {
      sourceData.undirectedLoops++;
      graph._undirectedSelfLoopCount++;
    }
  } else {
    sourceData.outDegree++;
    targetData.inDegree++;
    if (isSelfLoop) {
      sourceData.directedLoops++;
      graph._directedSelfLoopCount++;
    }
  }
  if (graph.multi) edgeData.attachMulti();
  else edgeData.attach();
  if (undirected) graph._undirectedSize++;
  else graph._directedSize++;
  eventData.key = edge;
  graph.emit("edgeAdded", eventData);
  return edge;
}
function mergeEdge(graph, name, mustGenerateKey, undirected, edge, source, target, attributes, asUpdater) {
  if (!undirected && graph.type === "undirected")
    throw new UsageGraphError(
      `Graph.${name}: you cannot merge/update a directed edge to an undirected graph. Use the #.mergeEdge/#.updateEdge or #.addUndirectedEdge instead.`
    );
  if (undirected && graph.type === "directed")
    throw new UsageGraphError(
      `Graph.${name}: you cannot merge/update an undirected edge to a directed graph. Use the #.mergeEdge/#.updateEdge or #.addDirectedEdge instead.`
    );
  if (attributes) {
    if (asUpdater) {
      if (typeof attributes !== "function")
        throw new InvalidArgumentsGraphError(
          `Graph.${name}: invalid updater function. Expecting a function but got "${attributes}"`
        );
    } else {
      if (!isPlainObject(attributes))
        throw new InvalidArgumentsGraphError(
          `Graph.${name}: invalid attributes. Expecting an object but got "${attributes}"`
        );
    }
  }
  source = "" + source;
  target = "" + target;
  let updater;
  if (asUpdater) {
    updater = attributes;
    attributes = void 0;
  }
  if (!graph.allowSelfLoops && source === target)
    throw new UsageGraphError(
      `Graph.${name}: source & target are the same ("${source}"), thus creating a loop explicitly forbidden by this graph 'allowSelfLoops' option set to false.`
    );
  let sourceData = graph._nodes.get(source);
  let targetData = graph._nodes.get(target);
  let edgeData;
  let alreadyExistingEdgeData;
  if (!mustGenerateKey) {
    edgeData = graph._edges.get(edge);
    if (edgeData) {
      if (edgeData.source.key !== source || edgeData.target.key !== target) {
        if (!undirected || edgeData.source.key !== target || edgeData.target.key !== source) {
          throw new UsageGraphError(
            `Graph.${name}: inconsistency detected when attempting to merge the "${edge}" edge with "${source}" source & "${target}" target vs. ("${edgeData.source.key}", "${edgeData.target.key}").`
          );
        }
      }
      alreadyExistingEdgeData = edgeData;
    }
  }
  if (!alreadyExistingEdgeData && !graph.multi && sourceData) {
    alreadyExistingEdgeData = undirected ? sourceData.undirected[target] : sourceData.out[target];
  }
  if (alreadyExistingEdgeData) {
    const info = [alreadyExistingEdgeData.key, false, false, false];
    if (asUpdater ? !updater : !attributes) return info;
    if (asUpdater) {
      const oldAttributes = alreadyExistingEdgeData.attributes;
      alreadyExistingEdgeData.attributes = updater(oldAttributes);
      graph.emit("edgeAttributesUpdated", {
        type: "replace",
        key: alreadyExistingEdgeData.key,
        attributes: alreadyExistingEdgeData.attributes
      });
    } else {
      assign(alreadyExistingEdgeData.attributes, attributes);
      graph.emit("edgeAttributesUpdated", {
        type: "merge",
        key: alreadyExistingEdgeData.key,
        attributes: alreadyExistingEdgeData.attributes,
        data: attributes
      });
    }
    return info;
  }
  attributes = attributes || {};
  if (asUpdater && updater) attributes = updater(attributes);
  const eventData = {
    key: null,
    undirected,
    source,
    target,
    attributes
  };
  if (mustGenerateKey) {
    edge = graph._edgeKeyGenerator();
  } else {
    edge = "" + edge;
    if (graph._edges.has(edge))
      throw new UsageGraphError(
        `Graph.${name}: the "${edge}" edge already exists in the graph.`
      );
  }
  let sourceWasAdded = false;
  let targetWasAdded = false;
  if (!sourceData) {
    sourceData = unsafeAddNode(graph, source, {});
    sourceWasAdded = true;
    if (source === target) {
      targetData = sourceData;
      targetWasAdded = true;
    }
  }
  if (!targetData) {
    targetData = unsafeAddNode(graph, target, {});
    targetWasAdded = true;
  }
  edgeData = new EdgeData(undirected, edge, sourceData, targetData, attributes);
  graph._edges.set(edge, edgeData);
  const isSelfLoop = source === target;
  if (undirected) {
    sourceData.undirectedDegree++;
    targetData.undirectedDegree++;
    if (isSelfLoop) {
      sourceData.undirectedLoops++;
      graph._undirectedSelfLoopCount++;
    }
  } else {
    sourceData.outDegree++;
    targetData.inDegree++;
    if (isSelfLoop) {
      sourceData.directedLoops++;
      graph._directedSelfLoopCount++;
    }
  }
  if (graph.multi) edgeData.attachMulti();
  else edgeData.attach();
  if (undirected) graph._undirectedSize++;
  else graph._directedSize++;
  eventData.key = edge;
  graph.emit("edgeAdded", eventData);
  return [edge, true, sourceWasAdded, targetWasAdded];
}
function dropEdgeFromData(graph, edgeData) {
  graph._edges.delete(edgeData.key);
  const { source: sourceData, target: targetData, attributes } = edgeData;
  const undirected = edgeData.undirected;
  const isSelfLoop = sourceData === targetData;
  if (undirected) {
    sourceData.undirectedDegree--;
    targetData.undirectedDegree--;
    if (isSelfLoop) {
      sourceData.undirectedLoops--;
      graph._undirectedSelfLoopCount--;
    }
  } else {
    sourceData.outDegree--;
    targetData.inDegree--;
    if (isSelfLoop) {
      sourceData.directedLoops--;
      graph._directedSelfLoopCount--;
    }
  }
  if (graph.multi) edgeData.detachMulti();
  else edgeData.detach();
  if (undirected) graph._undirectedSize--;
  else graph._directedSize--;
  graph.emit("edgeDropped", {
    key: edgeData.key,
    attributes,
    source: sourceData.key,
    target: targetData.key,
    undirected
  });
}
var Graph = class _Graph extends EventEmitter {
  constructor(options) {
    super();
    options = assign({}, DEFAULTS, options);
    if (typeof options.multi !== "boolean")
      throw new InvalidArgumentsGraphError(
        `Graph.constructor: invalid 'multi' option. Expecting a boolean but got "${options.multi}".`
      );
    if (!TYPES.has(options.type))
      throw new InvalidArgumentsGraphError(
        `Graph.constructor: invalid 'type' option. Should be one of "mixed", "directed" or "undirected" but got "${options.type}".`
      );
    if (typeof options.allowSelfLoops !== "boolean")
      throw new InvalidArgumentsGraphError(
        `Graph.constructor: invalid 'allowSelfLoops' option. Expecting a boolean but got "${options.allowSelfLoops}".`
      );
    const NodeDataClass = options.type === "mixed" ? MixedNodeData : options.type === "directed" ? DirectedNodeData : UndirectedNodeData;
    privateProperty(this, "NodeDataClass", NodeDataClass);
    const instancePrefix = "geid_" + INSTANCE_ID() + "_";
    let edgeId = 0;
    const edgeKeyGenerator = () => {
      let availableEdgeKey;
      do {
        availableEdgeKey = instancePrefix + edgeId++;
      } while (this._edges.has(availableEdgeKey));
      return availableEdgeKey;
    };
    privateProperty(this, "_attributes", {});
    privateProperty(this, "_nodes", /* @__PURE__ */ new Map());
    privateProperty(this, "_edges", /* @__PURE__ */ new Map());
    privateProperty(this, "_directedSize", 0);
    privateProperty(this, "_undirectedSize", 0);
    privateProperty(this, "_directedSelfLoopCount", 0);
    privateProperty(this, "_undirectedSelfLoopCount", 0);
    privateProperty(this, "_edgeKeyGenerator", edgeKeyGenerator);
    privateProperty(this, "_options", options);
    EMITTER_PROPS.forEach((prop) => privateProperty(this, prop, this[prop]));
    readOnlyProperty(this, "order", () => this._nodes.size);
    readOnlyProperty(this, "size", () => this._edges.size);
    readOnlyProperty(this, "directedSize", () => this._directedSize);
    readOnlyProperty(this, "undirectedSize", () => this._undirectedSize);
    readOnlyProperty(
      this,
      "selfLoopCount",
      () => this._directedSelfLoopCount + this._undirectedSelfLoopCount
    );
    readOnlyProperty(
      this,
      "directedSelfLoopCount",
      () => this._directedSelfLoopCount
    );
    readOnlyProperty(
      this,
      "undirectedSelfLoopCount",
      () => this._undirectedSelfLoopCount
    );
    readOnlyProperty(this, "multi", this._options.multi);
    readOnlyProperty(this, "type", this._options.type);
    readOnlyProperty(this, "allowSelfLoops", this._options.allowSelfLoops);
    readOnlyProperty(this, "implementation", () => "graphology");
  }
  _resetInstanceCounters() {
    this._directedSize = 0;
    this._undirectedSize = 0;
    this._directedSelfLoopCount = 0;
    this._undirectedSelfLoopCount = 0;
  }
  /**---------------------------------------------------------------------------
   * Read
   **---------------------------------------------------------------------------
   */
  /**
   * Method returning whether the given node is found in the graph.
   *
   * @param  {any}     node - The node.
   * @return {boolean}
   */
  hasNode(node) {
    return this._nodes.has("" + node);
  }
  /**
   * Method returning whether the given directed edge is found in the graph.
   *
   * Arity 1:
   * @param  {any}     edge - The edge's key.
   *
   * Arity 2:
   * @param  {any}     source - The edge's source.
   * @param  {any}     target - The edge's target.
   *
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the arguments are invalid.
   */
  hasDirectedEdge(source, target) {
    if (this.type === "undirected") return false;
    if (arguments.length === 1) {
      const edge = "" + source;
      const edgeData = this._edges.get(edge);
      return !!edgeData && !edgeData.undirected;
    } else if (arguments.length === 2) {
      source = "" + source;
      target = "" + target;
      const nodeData = this._nodes.get(source);
      if (!nodeData) return false;
      return nodeData.out.hasOwnProperty(target);
    }
    throw new InvalidArgumentsGraphError(
      `Graph.hasDirectedEdge: invalid arity (${arguments.length}, instead of 1 or 2). You can either ask for an edge id or for the existence of an edge between a source & a target.`
    );
  }
  /**
   * Method returning whether the given undirected edge is found in the graph.
   *
   * Arity 1:
   * @param  {any}     edge - The edge's key.
   *
   * Arity 2:
   * @param  {any}     source - The edge's source.
   * @param  {any}     target - The edge's target.
   *
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the arguments are invalid.
   */
  hasUndirectedEdge(source, target) {
    if (this.type === "directed") return false;
    if (arguments.length === 1) {
      const edge = "" + source;
      const edgeData = this._edges.get(edge);
      return !!edgeData && edgeData.undirected;
    } else if (arguments.length === 2) {
      source = "" + source;
      target = "" + target;
      const nodeData = this._nodes.get(source);
      if (!nodeData) return false;
      return nodeData.undirected.hasOwnProperty(target);
    }
    throw new InvalidArgumentsGraphError(
      `Graph.hasDirectedEdge: invalid arity (${arguments.length}, instead of 1 or 2). You can either ask for an edge id or for the existence of an edge between a source & a target.`
    );
  }
  /**
   * Method returning whether the given edge is found in the graph.
   *
   * Arity 1:
   * @param  {any}     edge - The edge's key.
   *
   * Arity 2:
   * @param  {any}     source - The edge's source.
   * @param  {any}     target - The edge's target.
   *
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the arguments are invalid.
   */
  hasEdge(source, target) {
    if (arguments.length === 1) {
      const edge = "" + source;
      return this._edges.has(edge);
    } else if (arguments.length === 2) {
      source = "" + source;
      target = "" + target;
      const nodeData = this._nodes.get(source);
      if (!nodeData) return false;
      return typeof nodeData.out !== "undefined" && nodeData.out.hasOwnProperty(target) || typeof nodeData.undirected !== "undefined" && nodeData.undirected.hasOwnProperty(target);
    }
    throw new InvalidArgumentsGraphError(
      `Graph.hasEdge: invalid arity (${arguments.length}, instead of 1 or 2). You can either ask for an edge id or for the existence of an edge between a source & a target.`
    );
  }
  /**
   * Method returning the edge matching source & target in a directed fashion.
   *
   * @param  {any} source - The edge's source.
   * @param  {any} target - The edge's target.
   *
   * @return {any|undefined}
   *
   * @throws {Error} - Will throw if the graph is multi.
   * @throws {Error} - Will throw if source or target doesn't exist.
   */
  directedEdge(source, target) {
    if (this.type === "undirected") return;
    source = "" + source;
    target = "" + target;
    if (this.multi)
      throw new UsageGraphError(
        "Graph.directedEdge: this method is irrelevant with multigraphs since there might be multiple edges between source & target. See #.directedEdges instead."
      );
    const sourceData = this._nodes.get(source);
    if (!sourceData)
      throw new NotFoundGraphError(
        `Graph.directedEdge: could not find the "${source}" source node in the graph.`
      );
    if (!this._nodes.has(target))
      throw new NotFoundGraphError(
        `Graph.directedEdge: could not find the "${target}" target node in the graph.`
      );
    const edgeData = sourceData.out && sourceData.out[target] || void 0;
    if (edgeData) return edgeData.key;
  }
  /**
   * Method returning the edge matching source & target in a undirected fashion.
   *
   * @param  {any} source - The edge's source.
   * @param  {any} target - The edge's target.
   *
   * @return {any|undefined}
   *
   * @throws {Error} - Will throw if the graph is multi.
   * @throws {Error} - Will throw if source or target doesn't exist.
   */
  undirectedEdge(source, target) {
    if (this.type === "directed") return;
    source = "" + source;
    target = "" + target;
    if (this.multi)
      throw new UsageGraphError(
        "Graph.undirectedEdge: this method is irrelevant with multigraphs since there might be multiple edges between source & target. See #.undirectedEdges instead."
      );
    const sourceData = this._nodes.get(source);
    if (!sourceData)
      throw new NotFoundGraphError(
        `Graph.undirectedEdge: could not find the "${source}" source node in the graph.`
      );
    if (!this._nodes.has(target))
      throw new NotFoundGraphError(
        `Graph.undirectedEdge: could not find the "${target}" target node in the graph.`
      );
    const edgeData = sourceData.undirected && sourceData.undirected[target] || void 0;
    if (edgeData) return edgeData.key;
  }
  /**
   * Method returning the edge matching source & target in a mixed fashion.
   *
   * @param  {any} source - The edge's source.
   * @param  {any} target - The edge's target.
   *
   * @return {any|undefined}
   *
   * @throws {Error} - Will throw if the graph is multi.
   * @throws {Error} - Will throw if source or target doesn't exist.
   */
  edge(source, target) {
    if (this.multi)
      throw new UsageGraphError(
        "Graph.edge: this method is irrelevant with multigraphs since there might be multiple edges between source & target. See #.edges instead."
      );
    source = "" + source;
    target = "" + target;
    const sourceData = this._nodes.get(source);
    if (!sourceData)
      throw new NotFoundGraphError(
        `Graph.edge: could not find the "${source}" source node in the graph.`
      );
    if (!this._nodes.has(target))
      throw new NotFoundGraphError(
        `Graph.edge: could not find the "${target}" target node in the graph.`
      );
    const edgeData = sourceData.out && sourceData.out[target] || sourceData.undirected && sourceData.undirected[target] || void 0;
    if (edgeData) return edgeData.key;
  }
  /**
   * Method returning whether two nodes are directed neighbors.
   *
   * @param  {any}     node     - The node's key.
   * @param  {any}     neighbor - The neighbor's key.
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  areDirectedNeighbors(node, neighbor) {
    node = "" + node;
    neighbor = "" + neighbor;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.areDirectedNeighbors: could not find the "${node}" node in the graph.`
      );
    if (this.type === "undirected") return false;
    return neighbor in nodeData.in || neighbor in nodeData.out;
  }
  /**
   * Method returning whether two nodes are out neighbors.
   *
   * @param  {any}     node     - The node's key.
   * @param  {any}     neighbor - The neighbor's key.
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  areOutNeighbors(node, neighbor) {
    node = "" + node;
    neighbor = "" + neighbor;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.areOutNeighbors: could not find the "${node}" node in the graph.`
      );
    if (this.type === "undirected") return false;
    return neighbor in nodeData.out;
  }
  /**
   * Method returning whether two nodes are in neighbors.
   *
   * @param  {any}     node     - The node's key.
   * @param  {any}     neighbor - The neighbor's key.
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  areInNeighbors(node, neighbor) {
    node = "" + node;
    neighbor = "" + neighbor;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.areInNeighbors: could not find the "${node}" node in the graph.`
      );
    if (this.type === "undirected") return false;
    return neighbor in nodeData.in;
  }
  /**
   * Method returning whether two nodes are undirected neighbors.
   *
   * @param  {any}     node     - The node's key.
   * @param  {any}     neighbor - The neighbor's key.
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  areUndirectedNeighbors(node, neighbor) {
    node = "" + node;
    neighbor = "" + neighbor;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.areUndirectedNeighbors: could not find the "${node}" node in the graph.`
      );
    if (this.type === "directed") return false;
    return neighbor in nodeData.undirected;
  }
  /**
   * Method returning whether two nodes are neighbors.
   *
   * @param  {any}     node     - The node's key.
   * @param  {any}     neighbor - The neighbor's key.
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  areNeighbors(node, neighbor) {
    node = "" + node;
    neighbor = "" + neighbor;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.areNeighbors: could not find the "${node}" node in the graph.`
      );
    if (this.type !== "undirected") {
      if (neighbor in nodeData.in || neighbor in nodeData.out) return true;
    }
    if (this.type !== "directed") {
      if (neighbor in nodeData.undirected) return true;
    }
    return false;
  }
  /**
   * Method returning whether two nodes are inbound neighbors.
   *
   * @param  {any}     node     - The node's key.
   * @param  {any}     neighbor - The neighbor's key.
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  areInboundNeighbors(node, neighbor) {
    node = "" + node;
    neighbor = "" + neighbor;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.areInboundNeighbors: could not find the "${node}" node in the graph.`
      );
    if (this.type !== "undirected") {
      if (neighbor in nodeData.in) return true;
    }
    if (this.type !== "directed") {
      if (neighbor in nodeData.undirected) return true;
    }
    return false;
  }
  /**
   * Method returning whether two nodes are outbound neighbors.
   *
   * @param  {any}     node     - The node's key.
   * @param  {any}     neighbor - The neighbor's key.
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  areOutboundNeighbors(node, neighbor) {
    node = "" + node;
    neighbor = "" + neighbor;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.areOutboundNeighbors: could not find the "${node}" node in the graph.`
      );
    if (this.type !== "undirected") {
      if (neighbor in nodeData.out) return true;
    }
    if (this.type !== "directed") {
      if (neighbor in nodeData.undirected) return true;
    }
    return false;
  }
  /**
   * Method returning the given node's in degree.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's in degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  inDegree(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.inDegree: could not find the "${node}" node in the graph.`
      );
    if (this.type === "undirected") return 0;
    return nodeData.inDegree;
  }
  /**
   * Method returning the given node's out degree.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's in degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  outDegree(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.outDegree: could not find the "${node}" node in the graph.`
      );
    if (this.type === "undirected") return 0;
    return nodeData.outDegree;
  }
  /**
   * Method returning the given node's directed degree.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's in degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  directedDegree(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.directedDegree: could not find the "${node}" node in the graph.`
      );
    if (this.type === "undirected") return 0;
    return nodeData.inDegree + nodeData.outDegree;
  }
  /**
   * Method returning the given node's undirected degree.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's in degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  undirectedDegree(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.undirectedDegree: could not find the "${node}" node in the graph.`
      );
    if (this.type === "directed") return 0;
    return nodeData.undirectedDegree;
  }
  /**
   * Method returning the given node's inbound degree.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's inbound degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  inboundDegree(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.inboundDegree: could not find the "${node}" node in the graph.`
      );
    let degree = 0;
    if (this.type !== "directed") {
      degree += nodeData.undirectedDegree;
    }
    if (this.type !== "undirected") {
      degree += nodeData.inDegree;
    }
    return degree;
  }
  /**
   * Method returning the given node's outbound degree.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's outbound degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  outboundDegree(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.outboundDegree: could not find the "${node}" node in the graph.`
      );
    let degree = 0;
    if (this.type !== "directed") {
      degree += nodeData.undirectedDegree;
    }
    if (this.type !== "undirected") {
      degree += nodeData.outDegree;
    }
    return degree;
  }
  /**
   * Method returning the given node's directed degree.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  degree(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.degree: could not find the "${node}" node in the graph.`
      );
    let degree = 0;
    if (this.type !== "directed") {
      degree += nodeData.undirectedDegree;
    }
    if (this.type !== "undirected") {
      degree += nodeData.inDegree + nodeData.outDegree;
    }
    return degree;
  }
  /**
   * Method returning the given node's in degree without considering self loops.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's in degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  inDegreeWithoutSelfLoops(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.inDegreeWithoutSelfLoops: could not find the "${node}" node in the graph.`
      );
    if (this.type === "undirected") return 0;
    return nodeData.inDegree - nodeData.directedLoops;
  }
  /**
   * Method returning the given node's out degree without considering self loops.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's in degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  outDegreeWithoutSelfLoops(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.outDegreeWithoutSelfLoops: could not find the "${node}" node in the graph.`
      );
    if (this.type === "undirected") return 0;
    return nodeData.outDegree - nodeData.directedLoops;
  }
  /**
   * Method returning the given node's directed degree without considering self loops.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's in degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  directedDegreeWithoutSelfLoops(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.directedDegreeWithoutSelfLoops: could not find the "${node}" node in the graph.`
      );
    if (this.type === "undirected") return 0;
    return nodeData.inDegree + nodeData.outDegree - nodeData.directedLoops * 2;
  }
  /**
   * Method returning the given node's undirected degree without considering self loops.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's in degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  undirectedDegreeWithoutSelfLoops(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.undirectedDegreeWithoutSelfLoops: could not find the "${node}" node in the graph.`
      );
    if (this.type === "directed") return 0;
    return nodeData.undirectedDegree - nodeData.undirectedLoops * 2;
  }
  /**
   * Method returning the given node's inbound degree without considering self loops.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's inbound degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  inboundDegreeWithoutSelfLoops(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.inboundDegreeWithoutSelfLoops: could not find the "${node}" node in the graph.`
      );
    let degree = 0;
    let loops = 0;
    if (this.type !== "directed") {
      degree += nodeData.undirectedDegree;
      loops += nodeData.undirectedLoops * 2;
    }
    if (this.type !== "undirected") {
      degree += nodeData.inDegree;
      loops += nodeData.directedLoops;
    }
    return degree - loops;
  }
  /**
   * Method returning the given node's outbound degree without considering self loops.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's outbound degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  outboundDegreeWithoutSelfLoops(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.outboundDegreeWithoutSelfLoops: could not find the "${node}" node in the graph.`
      );
    let degree = 0;
    let loops = 0;
    if (this.type !== "directed") {
      degree += nodeData.undirectedDegree;
      loops += nodeData.undirectedLoops * 2;
    }
    if (this.type !== "undirected") {
      degree += nodeData.outDegree;
      loops += nodeData.directedLoops;
    }
    return degree - loops;
  }
  /**
   * Method returning the given node's directed degree without considering self loops.
   *
   * @param  {any}     node - The node's key.
   * @return {number}       - The node's degree.
   *
   * @throws {Error} - Will throw if the node isn't in the graph.
   */
  degreeWithoutSelfLoops(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.degreeWithoutSelfLoops: could not find the "${node}" node in the graph.`
      );
    let degree = 0;
    let loops = 0;
    if (this.type !== "directed") {
      degree += nodeData.undirectedDegree;
      loops += nodeData.undirectedLoops * 2;
    }
    if (this.type !== "undirected") {
      degree += nodeData.inDegree + nodeData.outDegree;
      loops += nodeData.directedLoops * 2;
    }
    return degree - loops;
  }
  /**
   * Method returning the given edge's source.
   *
   * @param  {any} edge - The edge's key.
   * @return {any}      - The edge's source.
   *
   * @throws {Error} - Will throw if the edge isn't in the graph.
   */
  source(edge) {
    edge = "" + edge;
    const data = this._edges.get(edge);
    if (!data)
      throw new NotFoundGraphError(
        `Graph.source: could not find the "${edge}" edge in the graph.`
      );
    return data.source.key;
  }
  /**
   * Method returning the given edge's target.
   *
   * @param  {any} edge - The edge's key.
   * @return {any}      - The edge's target.
   *
   * @throws {Error} - Will throw if the edge isn't in the graph.
   */
  target(edge) {
    edge = "" + edge;
    const data = this._edges.get(edge);
    if (!data)
      throw new NotFoundGraphError(
        `Graph.target: could not find the "${edge}" edge in the graph.`
      );
    return data.target.key;
  }
  /**
   * Method returning the given edge's extremities.
   *
   * @param  {any}   edge - The edge's key.
   * @return {array}      - The edge's extremities.
   *
   * @throws {Error} - Will throw if the edge isn't in the graph.
   */
  extremities(edge) {
    edge = "" + edge;
    const edgeData = this._edges.get(edge);
    if (!edgeData)
      throw new NotFoundGraphError(
        `Graph.extremities: could not find the "${edge}" edge in the graph.`
      );
    return [edgeData.source.key, edgeData.target.key];
  }
  /**
   * Given a node & an edge, returns the other extremity of the edge.
   *
   * @param  {any}   node - The node's key.
   * @param  {any}   edge - The edge's key.
   * @return {any}        - The related node.
   *
   * @throws {Error} - Will throw if the edge isn't in the graph or if the
   *                   edge & node are not related.
   */
  opposite(node, edge) {
    node = "" + node;
    edge = "" + edge;
    const data = this._edges.get(edge);
    if (!data)
      throw new NotFoundGraphError(
        `Graph.opposite: could not find the "${edge}" edge in the graph.`
      );
    const source = data.source.key;
    const target = data.target.key;
    if (node === source) return target;
    if (node === target) return source;
    throw new NotFoundGraphError(
      `Graph.opposite: the "${node}" node is not attached to the "${edge}" edge (${source}, ${target}).`
    );
  }
  /**
   * Returns whether the given edge has the given node as extremity.
   *
   * @param  {any}     edge - The edge's key.
   * @param  {any}     node - The node's key.
   * @return {boolean}      - The related node.
   *
   * @throws {Error} - Will throw if either the node or the edge isn't in the graph.
   */
  hasExtremity(edge, node) {
    edge = "" + edge;
    node = "" + node;
    const data = this._edges.get(edge);
    if (!data)
      throw new NotFoundGraphError(
        `Graph.hasExtremity: could not find the "${edge}" edge in the graph.`
      );
    return data.source.key === node || data.target.key === node;
  }
  /**
   * Method returning whether the given edge is undirected.
   *
   * @param  {any}     edge - The edge's key.
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the edge isn't in the graph.
   */
  isUndirected(edge) {
    edge = "" + edge;
    const data = this._edges.get(edge);
    if (!data)
      throw new NotFoundGraphError(
        `Graph.isUndirected: could not find the "${edge}" edge in the graph.`
      );
    return data.undirected;
  }
  /**
   * Method returning whether the given edge is directed.
   *
   * @param  {any}     edge - The edge's key.
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the edge isn't in the graph.
   */
  isDirected(edge) {
    edge = "" + edge;
    const data = this._edges.get(edge);
    if (!data)
      throw new NotFoundGraphError(
        `Graph.isDirected: could not find the "${edge}" edge in the graph.`
      );
    return !data.undirected;
  }
  /**
   * Method returning whether the given edge is a self loop.
   *
   * @param  {any}     edge - The edge's key.
   * @return {boolean}
   *
   * @throws {Error} - Will throw if the edge isn't in the graph.
   */
  isSelfLoop(edge) {
    edge = "" + edge;
    const data = this._edges.get(edge);
    if (!data)
      throw new NotFoundGraphError(
        `Graph.isSelfLoop: could not find the "${edge}" edge in the graph.`
      );
    return data.source === data.target;
  }
  /**---------------------------------------------------------------------------
   * Mutation
   **---------------------------------------------------------------------------
   */
  /**
   * Method used to add a node to the graph.
   *
   * @param  {any}    node         - The node.
   * @param  {object} [attributes] - Optional attributes.
   * @return {any}                 - The node.
   *
   * @throws {Error} - Will throw if the given node already exist.
   * @throws {Error} - Will throw if the given attributes are not an object.
   */
  addNode(node, attributes) {
    const nodeData = addNode(this, node, attributes);
    return nodeData.key;
  }
  /**
   * Method used to merge a node into the graph.
   *
   * @param  {any}    node         - The node.
   * @param  {object} [attributes] - Optional attributes.
   * @return {any}                 - The node.
   */
  mergeNode(node, attributes) {
    if (attributes && !isPlainObject(attributes))
      throw new InvalidArgumentsGraphError(
        `Graph.mergeNode: invalid attributes. Expecting an object but got "${attributes}"`
      );
    node = "" + node;
    attributes = attributes || {};
    let data = this._nodes.get(node);
    if (data) {
      if (attributes) {
        assign(data.attributes, attributes);
        this.emit("nodeAttributesUpdated", {
          type: "merge",
          key: node,
          attributes: data.attributes,
          data: attributes
        });
      }
      return [node, false];
    }
    data = new this.NodeDataClass(node, attributes);
    this._nodes.set(node, data);
    this.emit("nodeAdded", {
      key: node,
      attributes
    });
    return [node, true];
  }
  /**
   * Method used to add a node if it does not exist in the graph or else to
   * update its attributes using a function.
   *
   * @param  {any}      node      - The node.
   * @param  {function} [updater] - Optional updater function.
   * @return {any}                - The node.
   */
  updateNode(node, updater) {
    if (updater && typeof updater !== "function")
      throw new InvalidArgumentsGraphError(
        `Graph.updateNode: invalid updater function. Expecting a function but got "${updater}"`
      );
    node = "" + node;
    let data = this._nodes.get(node);
    if (data) {
      if (updater) {
        const oldAttributes = data.attributes;
        data.attributes = updater(oldAttributes);
        this.emit("nodeAttributesUpdated", {
          type: "replace",
          key: node,
          attributes: data.attributes
        });
      }
      return [node, false];
    }
    const attributes = updater ? updater({}) : {};
    data = new this.NodeDataClass(node, attributes);
    this._nodes.set(node, data);
    this.emit("nodeAdded", {
      key: node,
      attributes
    });
    return [node, true];
  }
  /**
   * Method used to drop a single node & all its attached edges from the graph.
   *
   * @param  {any}    node - The node.
   * @return {Graph}
   *
   * @throws {Error} - Will throw if the node doesn't exist.
   */
  dropNode(node) {
    node = "" + node;
    const nodeData = this._nodes.get(node);
    if (!nodeData)
      throw new NotFoundGraphError(
        `Graph.dropNode: could not find the "${node}" node in the graph.`
      );
    let edgeData;
    if (this.type !== "undirected") {
      for (const neighbor in nodeData.out) {
        edgeData = nodeData.out[neighbor];
        do {
          dropEdgeFromData(this, edgeData);
          edgeData = edgeData.next;
        } while (edgeData);
      }
      for (const neighbor in nodeData.in) {
        edgeData = nodeData.in[neighbor];
        do {
          dropEdgeFromData(this, edgeData);
          edgeData = edgeData.next;
        } while (edgeData);
      }
    }
    if (this.type !== "directed") {
      for (const neighbor in nodeData.undirected) {
        edgeData = nodeData.undirected[neighbor];
        do {
          dropEdgeFromData(this, edgeData);
          edgeData = edgeData.next;
        } while (edgeData);
      }
    }
    this._nodes.delete(node);
    this.emit("nodeDropped", {
      key: node,
      attributes: nodeData.attributes
    });
  }
  /**
   * Method used to drop a single edge from the graph.
   *
   * Arity 1:
   * @param  {any}    edge - The edge.
   *
   * Arity 2:
   * @param  {any}    source - Source node.
   * @param  {any}    target - Target node.
   *
   * @return {Graph}
   *
   * @throws {Error} - Will throw if the edge doesn't exist.
   */
  dropEdge(edge) {
    let edgeData;
    if (arguments.length > 1) {
      const source = "" + arguments[0];
      const target = "" + arguments[1];
      edgeData = getMatchingEdge(this, source, target, this.type);
      if (!edgeData)
        throw new NotFoundGraphError(
          `Graph.dropEdge: could not find the "${source}" -> "${target}" edge in the graph.`
        );
    } else {
      edge = "" + edge;
      edgeData = this._edges.get(edge);
      if (!edgeData)
        throw new NotFoundGraphError(
          `Graph.dropEdge: could not find the "${edge}" edge in the graph.`
        );
    }
    dropEdgeFromData(this, edgeData);
    return this;
  }
  /**
   * Method used to drop a single directed edge from the graph.
   *
   * @param  {any}    source - Source node.
   * @param  {any}    target - Target node.
   *
   * @return {Graph}
   *
   * @throws {Error} - Will throw if the edge doesn't exist.
   */
  dropDirectedEdge(source, target) {
    if (arguments.length < 2)
      throw new UsageGraphError(
        "Graph.dropDirectedEdge: it does not make sense to try and drop a directed edge by key. What if the edge with this key is undirected? Use #.dropEdge for this purpose instead."
      );
    if (this.multi)
      throw new UsageGraphError(
        "Graph.dropDirectedEdge: cannot use a {source,target} combo when dropping an edge in a MultiGraph since we cannot infer the one you want to delete as there could be multiple ones."
      );
    source = "" + source;
    target = "" + target;
    const edgeData = getMatchingEdge(this, source, target, "directed");
    if (!edgeData)
      throw new NotFoundGraphError(
        `Graph.dropDirectedEdge: could not find a "${source}" -> "${target}" edge in the graph.`
      );
    dropEdgeFromData(this, edgeData);
    return this;
  }
  /**
   * Method used to drop a single undirected edge from the graph.
   *
   * @param  {any}    source - Source node.
   * @param  {any}    target - Target node.
   *
   * @return {Graph}
   *
   * @throws {Error} - Will throw if the edge doesn't exist.
   */
  dropUndirectedEdge(source, target) {
    if (arguments.length < 2)
      throw new UsageGraphError(
        "Graph.dropUndirectedEdge: it does not make sense to drop a directed edge by key. What if the edge with this key is undirected? Use #.dropEdge for this purpose instead."
      );
    if (this.multi)
      throw new UsageGraphError(
        "Graph.dropUndirectedEdge: cannot use a {source,target} combo when dropping an edge in a MultiGraph since we cannot infer the one you want to delete as there could be multiple ones."
      );
    const edgeData = getMatchingEdge(this, source, target, "undirected");
    if (!edgeData)
      throw new NotFoundGraphError(
        `Graph.dropUndirectedEdge: could not find a "${source}" -> "${target}" edge in the graph.`
      );
    dropEdgeFromData(this, edgeData);
    return this;
  }
  /**
   * Method used to remove every edge & every node from the graph.
   *
   * @return {Graph}
   */
  clear() {
    this._edges.clear();
    this._nodes.clear();
    this._resetInstanceCounters();
    this.emit("cleared");
  }
  /**
   * Method used to remove every edge from the graph.
   *
   * @return {Graph}
   */
  clearEdges() {
    const iterator = this._nodes.values();
    let step;
    while (step = iterator.next(), step.done !== true) {
      step.value.clear();
    }
    this._edges.clear();
    this._resetInstanceCounters();
    this.emit("edgesCleared");
  }
  /**---------------------------------------------------------------------------
   * Attributes-related methods
   **---------------------------------------------------------------------------
   */
  /**
   * Method returning the desired graph's attribute.
   *
   * @param  {string} name - Name of the attribute.
   * @return {any}
   */
  getAttribute(name) {
    return this._attributes[name];
  }
  /**
   * Method returning the graph's attributes.
   *
   * @return {object}
   */
  getAttributes() {
    return this._attributes;
  }
  /**
   * Method returning whether the graph has the desired attribute.
   *
   * @param  {string}  name - Name of the attribute.
   * @return {boolean}
   */
  hasAttribute(name) {
    return this._attributes.hasOwnProperty(name);
  }
  /**
   * Method setting a value for the desired graph's attribute.
   *
   * @param  {string}  name  - Name of the attribute.
   * @param  {any}     value - Value for the attribute.
   * @return {Graph}
   */
  setAttribute(name, value) {
    this._attributes[name] = value;
    this.emit("attributesUpdated", {
      type: "set",
      attributes: this._attributes,
      name
    });
    return this;
  }
  /**
   * Method using a function to update the desired graph's attribute's value.
   *
   * @param  {string}   name    - Name of the attribute.
   * @param  {function} updater - Function use to update the attribute's value.
   * @return {Graph}
   */
  updateAttribute(name, updater) {
    if (typeof updater !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.updateAttribute: updater should be a function."
      );
    const value = this._attributes[name];
    this._attributes[name] = updater(value);
    this.emit("attributesUpdated", {
      type: "set",
      attributes: this._attributes,
      name
    });
    return this;
  }
  /**
   * Method removing the desired graph's attribute.
   *
   * @param  {string} name  - Name of the attribute.
   * @return {Graph}
   */
  removeAttribute(name) {
    delete this._attributes[name];
    this.emit("attributesUpdated", {
      type: "remove",
      attributes: this._attributes,
      name
    });
    return this;
  }
  /**
   * Method replacing the graph's attributes.
   *
   * @param  {object} attributes - New attributes.
   * @return {Graph}
   *
   * @throws {Error} - Will throw if given attributes are not a plain object.
   */
  replaceAttributes(attributes) {
    if (!isPlainObject(attributes))
      throw new InvalidArgumentsGraphError(
        "Graph.replaceAttributes: provided attributes are not a plain object."
      );
    this._attributes = attributes;
    this.emit("attributesUpdated", {
      type: "replace",
      attributes: this._attributes
    });
    return this;
  }
  /**
   * Method merging the graph's attributes.
   *
   * @param  {object} attributes - Attributes to merge.
   * @return {Graph}
   *
   * @throws {Error} - Will throw if given attributes are not a plain object.
   */
  mergeAttributes(attributes) {
    if (!isPlainObject(attributes))
      throw new InvalidArgumentsGraphError(
        "Graph.mergeAttributes: provided attributes are not a plain object."
      );
    assign(this._attributes, attributes);
    this.emit("attributesUpdated", {
      type: "merge",
      attributes: this._attributes,
      data: attributes
    });
    return this;
  }
  /**
   * Method updating the graph's attributes.
   *
   * @param  {function} updater - Function used to update the attributes.
   * @return {Graph}
   *
   * @throws {Error} - Will throw if given updater is not a function.
   */
  updateAttributes(updater) {
    if (typeof updater !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.updateAttributes: provided updater is not a function."
      );
    this._attributes = updater(this._attributes);
    this.emit("attributesUpdated", {
      type: "update",
      attributes: this._attributes
    });
    return this;
  }
  /**
   * Method used to update each node's attributes using the given function.
   *
   * @param {function}  updater - Updater function to use.
   * @param {object}    [hints] - Optional hints.
   */
  updateEachNodeAttributes(updater, hints) {
    if (typeof updater !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.updateEachNodeAttributes: expecting an updater function."
      );
    if (hints && !validateHints(hints))
      throw new InvalidArgumentsGraphError(
        "Graph.updateEachNodeAttributes: invalid hints. Expecting an object having the following shape: {attributes?: [string]}"
      );
    const iterator = this._nodes.values();
    let step, nodeData;
    while (step = iterator.next(), step.done !== true) {
      nodeData = step.value;
      nodeData.attributes = updater(nodeData.key, nodeData.attributes);
    }
    this.emit("eachNodeAttributesUpdated", {
      hints: hints ? hints : null
    });
  }
  /**
   * Method used to update each edge's attributes using the given function.
   *
   * @param {function}  updater - Updater function to use.
   * @param {object}    [hints] - Optional hints.
   */
  updateEachEdgeAttributes(updater, hints) {
    if (typeof updater !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.updateEachEdgeAttributes: expecting an updater function."
      );
    if (hints && !validateHints(hints))
      throw new InvalidArgumentsGraphError(
        "Graph.updateEachEdgeAttributes: invalid hints. Expecting an object having the following shape: {attributes?: [string]}"
      );
    const iterator = this._edges.values();
    let step, edgeData, sourceData, targetData;
    while (step = iterator.next(), step.done !== true) {
      edgeData = step.value;
      sourceData = edgeData.source;
      targetData = edgeData.target;
      edgeData.attributes = updater(
        edgeData.key,
        edgeData.attributes,
        sourceData.key,
        targetData.key,
        sourceData.attributes,
        targetData.attributes,
        edgeData.undirected
      );
    }
    this.emit("eachEdgeAttributesUpdated", {
      hints: hints ? hints : null
    });
  }
  /**---------------------------------------------------------------------------
   * Iteration-related methods
   **---------------------------------------------------------------------------
   */
  /**
   * Method iterating over the graph's adjacency using the given callback.
   *
   * @param  {function}  callback - Callback to use.
   */
  forEachAdjacencyEntry(callback) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.forEachAdjacencyEntry: expecting a callback."
      );
    forEachAdjacency(false, false, false, this, callback);
  }
  forEachAdjacencyEntryWithOrphans(callback) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.forEachAdjacencyEntryWithOrphans: expecting a callback."
      );
    forEachAdjacency(false, false, true, this, callback);
  }
  /**
   * Method iterating over the graph's assymetric adjacency using the given callback.
   *
   * @param  {function}  callback - Callback to use.
   */
  forEachAssymetricAdjacencyEntry(callback) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.forEachAssymetricAdjacencyEntry: expecting a callback."
      );
    forEachAdjacency(false, true, false, this, callback);
  }
  forEachAssymetricAdjacencyEntryWithOrphans(callback) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.forEachAssymetricAdjacencyEntryWithOrphans: expecting a callback."
      );
    forEachAdjacency(false, true, true, this, callback);
  }
  /**
   * Method returning the list of the graph's nodes.
   *
   * @return {array} - The nodes.
   */
  nodes() {
    return Array.from(this._nodes.keys());
  }
  /**
   * Method iterating over the graph's nodes using the given callback.
   *
   * @param  {function}  callback - Callback (key, attributes, index).
   */
  forEachNode(callback) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.forEachNode: expecting a callback."
      );
    const iterator = this._nodes.values();
    let step, nodeData;
    while (step = iterator.next(), step.done !== true) {
      nodeData = step.value;
      callback(nodeData.key, nodeData.attributes);
    }
  }
  /**
   * Method iterating attempting to find a node matching the given predicate
   * function.
   *
   * @param  {function}  callback - Callback (key, attributes).
   */
  findNode(callback) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.findNode: expecting a callback."
      );
    const iterator = this._nodes.values();
    let step, nodeData;
    while (step = iterator.next(), step.done !== true) {
      nodeData = step.value;
      if (callback(nodeData.key, nodeData.attributes)) return nodeData.key;
    }
    return;
  }
  /**
   * Method mapping nodes.
   *
   * @param  {function}  callback - Callback (key, attributes).
   */
  mapNodes(callback) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.mapNode: expecting a callback."
      );
    const iterator = this._nodes.values();
    let step, nodeData;
    const result = new Array(this.order);
    let i = 0;
    while (step = iterator.next(), step.done !== true) {
      nodeData = step.value;
      result[i++] = callback(nodeData.key, nodeData.attributes);
    }
    return result;
  }
  /**
   * Method returning whether some node verify the given predicate.
   *
   * @param  {function}  callback - Callback (key, attributes).
   */
  someNode(callback) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.someNode: expecting a callback."
      );
    const iterator = this._nodes.values();
    let step, nodeData;
    while (step = iterator.next(), step.done !== true) {
      nodeData = step.value;
      if (callback(nodeData.key, nodeData.attributes)) return true;
    }
    return false;
  }
  /**
   * Method returning whether all node verify the given predicate.
   *
   * @param  {function}  callback - Callback (key, attributes).
   */
  everyNode(callback) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.everyNode: expecting a callback."
      );
    const iterator = this._nodes.values();
    let step, nodeData;
    while (step = iterator.next(), step.done !== true) {
      nodeData = step.value;
      if (!callback(nodeData.key, nodeData.attributes)) return false;
    }
    return true;
  }
  /**
   * Method filtering nodes.
   *
   * @param  {function}  callback - Callback (key, attributes).
   */
  filterNodes(callback) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.filterNodes: expecting a callback."
      );
    const iterator = this._nodes.values();
    let step, nodeData;
    const result = [];
    while (step = iterator.next(), step.done !== true) {
      nodeData = step.value;
      if (callback(nodeData.key, nodeData.attributes))
        result.push(nodeData.key);
    }
    return result;
  }
  /**
   * Method reducing nodes.
   *
   * @param  {function}  callback - Callback (accumulator, key, attributes).
   */
  reduceNodes(callback, initialValue) {
    if (typeof callback !== "function")
      throw new InvalidArgumentsGraphError(
        "Graph.reduceNodes: expecting a callback."
      );
    if (arguments.length < 2)
      throw new InvalidArgumentsGraphError(
        "Graph.reduceNodes: missing initial value. You must provide it because the callback takes more than one argument and we cannot infer the initial value from the first iteration, as you could with a simple array."
      );
    let accumulator = initialValue;
    const iterator = this._nodes.values();
    let step, nodeData;
    while (step = iterator.next(), step.done !== true) {
      nodeData = step.value;
      accumulator = callback(accumulator, nodeData.key, nodeData.attributes);
    }
    return accumulator;
  }
  /**
   * Method returning an iterator over the graph's node entries.
   *
   * @return {Iterator}
   */
  nodeEntries() {
    const iterator = this._nodes.values();
    return {
      [Symbol.iterator]() {
        return this;
      },
      next() {
        const step = iterator.next();
        if (step.done) return step;
        const data = step.value;
        return {
          value: { node: data.key, attributes: data.attributes },
          done: false
        };
      }
    };
  }
  /**---------------------------------------------------------------------------
   * Serialization
   **---------------------------------------------------------------------------
   */
  /**
   * Method used to export the whole graph.
   *
   * @return {object} - The serialized graph.
   */
  export() {
    const nodes = new Array(this._nodes.size);
    let i = 0;
    this._nodes.forEach((data, key) => {
      nodes[i++] = serializeNode(key, data);
    });
    const edges = new Array(this._edges.size);
    i = 0;
    this._edges.forEach((data, key) => {
      edges[i++] = serializeEdge(this.type, key, data);
    });
    return {
      options: {
        type: this.type,
        multi: this.multi,
        allowSelfLoops: this.allowSelfLoops
      },
      attributes: this.getAttributes(),
      nodes,
      edges
    };
  }
  /**
   * Method used to import a serialized graph.
   *
   * @param  {object|Graph} data  - The serialized graph.
   * @param  {boolean}      merge - Whether to merge data.
   * @return {Graph}              - Returns itself for chaining.
   */
  import(data, merge = false) {
    if (data instanceof _Graph) {
      data.forEachNode((n, a) => {
        if (merge) this.mergeNode(n, a);
        else this.addNode(n, a);
      });
      data.forEachEdge((e, a, s, t, _sa, _ta, u) => {
        if (merge) {
          if (u) this.mergeUndirectedEdgeWithKey(e, s, t, a);
          else this.mergeDirectedEdgeWithKey(e, s, t, a);
        } else {
          if (u) this.addUndirectedEdgeWithKey(e, s, t, a);
          else this.addDirectedEdgeWithKey(e, s, t, a);
        }
      });
      return this;
    }
    if (!isPlainObject(data))
      throw new InvalidArgumentsGraphError(
        "Graph.import: invalid argument. Expecting a serialized graph or, alternatively, a Graph instance."
      );
    if (data.attributes) {
      if (!isPlainObject(data.attributes))
        throw new InvalidArgumentsGraphError(
          "Graph.import: invalid attributes. Expecting a plain object."
        );
      if (merge) this.mergeAttributes(data.attributes);
      else this.replaceAttributes(data.attributes);
    }
    let i, l, list, node, edge;
    if (data.nodes) {
      list = data.nodes;
      if (!Array.isArray(list))
        throw new InvalidArgumentsGraphError(
          "Graph.import: invalid nodes. Expecting an array."
        );
      for (i = 0, l = list.length; i < l; i++) {
        node = list[i];
        validateSerializedNode(node);
        const { key, attributes } = node;
        if (merge) this.mergeNode(key, attributes);
        else this.addNode(key, attributes);
      }
    }
    if (data.edges) {
      let undirectedByDefault = false;
      if (this.type === "undirected") {
        undirectedByDefault = true;
      }
      list = data.edges;
      if (!Array.isArray(list))
        throw new InvalidArgumentsGraphError(
          "Graph.import: invalid edges. Expecting an array."
        );
      for (i = 0, l = list.length; i < l; i++) {
        edge = list[i];
        validateSerializedEdge(edge);
        const {
          source,
          target,
          attributes,
          undirected = undirectedByDefault
        } = edge;
        let method;
        if ("key" in edge) {
          method = merge ? undirected ? this.mergeUndirectedEdgeWithKey : this.mergeDirectedEdgeWithKey : undirected ? this.addUndirectedEdgeWithKey : this.addDirectedEdgeWithKey;
          method.call(this, edge.key, source, target, attributes);
        } else {
          method = merge ? undirected ? this.mergeUndirectedEdge : this.mergeDirectedEdge : undirected ? this.addUndirectedEdge : this.addDirectedEdge;
          method.call(this, source, target, attributes);
        }
      }
    }
    return this;
  }
  /**---------------------------------------------------------------------------
   * Utils
   **---------------------------------------------------------------------------
   */
  /**
   * Method returning a null copy of the graph, i.e. a graph without nodes
   * & edges but with the exact same options.
   *
   * @param  {object} options - Options to merge with the current ones.
   * @return {Graph}          - The null copy.
   */
  nullCopy(options) {
    const graph = new _Graph(assign({}, this._options, options));
    graph.replaceAttributes(assign({}, this.getAttributes()));
    return graph;
  }
  /**
   * Method returning an empty copy of the graph, i.e. a graph without edges but
   * with the exact same options.
   *
   * @param  {object} options - Options to merge with the current ones.
   * @return {Graph}          - The empty copy.
   */
  emptyCopy(options) {
    const graph = this.nullCopy(options);
    this._nodes.forEach((nodeData, key) => {
      const attributes = assign({}, nodeData.attributes);
      nodeData = new graph.NodeDataClass(key, attributes);
      graph._nodes.set(key, nodeData);
    });
    return graph;
  }
  /**
   * Method returning an exact copy of the graph.
   *
   * @param  {object} options - Upgrade options.
   * @return {Graph}          - The copy.
   */
  copy(options) {
    options = options || {};
    if (typeof options.type === "string" && options.type !== this.type && options.type !== "mixed")
      throw new UsageGraphError(
        `Graph.copy: cannot create an incompatible copy from "${this.type}" type to "${options.type}" because this would mean losing information about the current graph.`
      );
    if (typeof options.multi === "boolean" && options.multi !== this.multi && options.multi !== true)
      throw new UsageGraphError(
        "Graph.copy: cannot create an incompatible copy by downgrading a multi graph to a simple one because this would mean losing information about the current graph."
      );
    if (typeof options.allowSelfLoops === "boolean" && options.allowSelfLoops !== this.allowSelfLoops && options.allowSelfLoops !== true)
      throw new UsageGraphError(
        "Graph.copy: cannot create an incompatible copy from a graph allowing self loops to one that does not because this would mean losing information about the current graph."
      );
    const graph = this.emptyCopy(options);
    const iterator = this._edges.values();
    let step, edgeData;
    while (step = iterator.next(), step.done !== true) {
      edgeData = step.value;
      addEdge(
        graph,
        "copy",
        false,
        edgeData.undirected,
        edgeData.key,
        edgeData.source.key,
        edgeData.target.key,
        assign({}, edgeData.attributes)
      );
    }
    return graph;
  }
  /**---------------------------------------------------------------------------
   * Known methods
   **---------------------------------------------------------------------------
   */
  /**
   * Method used by JavaScript to perform JSON serialization.
   *
   * @return {object} - The serialized graph.
   */
  toJSON() {
    return this.export();
  }
  /**
   * Method returning [object Graph].
   */
  toString() {
    return "[object Graph]";
  }
  /**
   * Method used internally by node's console to display a custom object.
   *
   * @return {object} - Formatted object representation of the graph.
   */
  inspect() {
    const nodes = {};
    this._nodes.forEach((data, key) => {
      nodes[key] = data.attributes;
    });
    const edges = {}, multiIndex = {};
    this._edges.forEach((data, key) => {
      const direction = data.undirected ? "--" : "->";
      let label = "";
      let source = data.source.key;
      let target = data.target.key;
      let tmp;
      if (data.undirected && source > target) {
        tmp = source;
        source = target;
        target = tmp;
      }
      const desc = `(${source})${direction}(${target})`;
      if (!key.startsWith("geid_")) {
        label += `[${key}]: `;
      } else if (this.multi) {
        if (typeof multiIndex[desc] === "undefined") {
          multiIndex[desc] = 0;
        } else {
          multiIndex[desc]++;
        }
        label += `${multiIndex[desc]}. `;
      }
      label += desc;
      edges[label] = data.attributes;
    });
    const dummy = {};
    for (const k in this) {
      if (this.hasOwnProperty(k) && !EMITTER_PROPS.has(k) && typeof this[k] !== "function" && typeof k !== "symbol")
        dummy[k] = this[k];
    }
    dummy.attributes = this._attributes;
    dummy.nodes = nodes;
    dummy.edges = edges;
    privateProperty(dummy, "constructor", this.constructor);
    return dummy;
  }
};
if (typeof Symbol !== "undefined")
  Graph.prototype[Symbol.for("nodejs.util.inspect.custom")] = Graph.prototype.inspect;
EDGE_ADD_METHODS.forEach((method) => {
  ["add", "merge", "update"].forEach((verb) => {
    const name = method.name(verb);
    const fn = verb === "add" ? addEdge : mergeEdge;
    if (method.generateKey) {
      Graph.prototype[name] = function(source, target, attributes) {
        return fn(
          this,
          name,
          true,
          (method.type || this.type) === "undirected",
          null,
          source,
          target,
          attributes,
          verb === "update"
        );
      };
    } else {
      Graph.prototype[name] = function(edge, source, target, attributes) {
        return fn(
          this,
          name,
          false,
          (method.type || this.type) === "undirected",
          edge,
          source,
          target,
          attributes,
          verb === "update"
        );
      };
    }
  });
});
attachNodeAttributesMethods(Graph);
attachEdgeAttributesMethods(Graph);
attachEdgeIterationMethods(Graph);
attachNeighborIterationMethods(Graph);
var DirectedGraph = class extends Graph {
  constructor(options) {
    const finalOptions = assign({ type: "directed" }, options);
    if ("multi" in finalOptions && finalOptions.multi !== false)
      throw new InvalidArgumentsGraphError(
        "DirectedGraph.from: inconsistent indication that the graph should be multi in given options!"
      );
    if (finalOptions.type !== "directed")
      throw new InvalidArgumentsGraphError(
        'DirectedGraph.from: inconsistent "' + finalOptions.type + '" type in given options!'
      );
    super(finalOptions);
  }
};
var UndirectedGraph = class extends Graph {
  constructor(options) {
    const finalOptions = assign({ type: "undirected" }, options);
    if ("multi" in finalOptions && finalOptions.multi !== false)
      throw new InvalidArgumentsGraphError(
        "UndirectedGraph.from: inconsistent indication that the graph should be multi in given options!"
      );
    if (finalOptions.type !== "undirected")
      throw new InvalidArgumentsGraphError(
        'UndirectedGraph.from: inconsistent "' + finalOptions.type + '" type in given options!'
      );
    super(finalOptions);
  }
};
var MultiGraph = class extends Graph {
  constructor(options) {
    const finalOptions = assign({ multi: true }, options);
    if ("multi" in finalOptions && finalOptions.multi !== true)
      throw new InvalidArgumentsGraphError(
        "MultiGraph.from: inconsistent indication that the graph should be simple in given options!"
      );
    super(finalOptions);
  }
};
var MultiDirectedGraph = class extends Graph {
  constructor(options) {
    const finalOptions = assign({ type: "directed", multi: true }, options);
    if ("multi" in finalOptions && finalOptions.multi !== true)
      throw new InvalidArgumentsGraphError(
        "MultiDirectedGraph.from: inconsistent indication that the graph should be simple in given options!"
      );
    if (finalOptions.type !== "directed")
      throw new InvalidArgumentsGraphError(
        'MultiDirectedGraph.from: inconsistent "' + finalOptions.type + '" type in given options!'
      );
    super(finalOptions);
  }
};
var MultiUndirectedGraph = class extends Graph {
  constructor(options) {
    const finalOptions = assign({ type: "undirected", multi: true }, options);
    if ("multi" in finalOptions && finalOptions.multi !== true)
      throw new InvalidArgumentsGraphError(
        "MultiUndirectedGraph.from: inconsistent indication that the graph should be simple in given options!"
      );
    if (finalOptions.type !== "undirected")
      throw new InvalidArgumentsGraphError(
        'MultiUndirectedGraph.from: inconsistent "' + finalOptions.type + '" type in given options!'
      );
    super(finalOptions);
  }
};
function attachStaticFromMethod(Class) {
  Class.from = function(data, options) {
    const finalOptions = assign({}, data.options, options);
    const instance = new Class(finalOptions);
    instance.import(data);
    return instance;
  };
}
attachStaticFromMethod(Graph);
attachStaticFromMethod(DirectedGraph);
attachStaticFromMethod(UndirectedGraph);
attachStaticFromMethod(MultiGraph);
attachStaticFromMethod(MultiDirectedGraph);
attachStaticFromMethod(MultiUndirectedGraph);
Graph.Graph = Graph;
Graph.DirectedGraph = DirectedGraph;
Graph.UndirectedGraph = UndirectedGraph;
Graph.MultiGraph = MultiGraph;
Graph.MultiDirectedGraph = MultiDirectedGraph;
Graph.MultiUndirectedGraph = MultiUndirectedGraph;
Graph.InvalidArgumentsGraphError = InvalidArgumentsGraphError;
Graph.NotFoundGraphError = NotFoundGraphError;
Graph.UsageGraphError = UsageGraphError;

// ../../packages/core/dist/index-engine.js
var import_graphology_layout_forceatlas2 = __toESM(require_graphology_layout_forceatlas2(), 1);
var import_graphology_shortest_path = __toESM(require_graphology_shortest_path(), 1);
var COMMUNITY_PALETTE = [
  "#38bdf8",
  "#34d399",
  "#f59e0b",
  "#a78bfa",
  "#fb7185",
  "#2dd4bf",
  "#fb923c",
  "#60a5fa",
  "#c084fc",
  "#4ade80",
  "#f472b6",
  "#facc15",
  "#818cf8",
  "#22d3ee",
  "#e879f9",
  "#a3e635"
];
var MAX_PAGE_BYTES = 44e4;
var SUPERGRAPH_NODE_THRESHOLD = 5e3;
var textEncoder = new TextEncoder();
function hslToHex(hueDeg, satPct, lightPct) {
  const h = (hueDeg % 360 + 360) % 360;
  const s = Math.max(0, Math.min(1, satPct / 100));
  const l = Math.max(0, Math.min(1, lightPct / 100));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(h / 60 % 2 - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
function communityColor(communityId, index) {
  if (index < COMMUNITY_PALETTE.length) {
    return COMMUNITY_PALETTE[index];
  }
  let hash = 0;
  for (let i = 0; i < communityId.length; i += 1) {
    hash = hash * 31 + communityId.charCodeAt(i) >>> 0;
  }
  const hue = (Math.round((index - COMMUNITY_PALETTE.length) * 137.508) + hash % 47) % 360;
  return hslToHex(hue, 72, 60);
}
function normalizeConfidence(raw) {
  return raw?.toUpperCase() === "INFERRED" ? "INFERRED" : "EXTRACTED";
}
function normalizePath(p) {
  if (!p)
    return "";
  return p.replace(/\\/g, "/").replace(/^\.\//, "");
}
function isTestFile(sourceFile) {
  if (!sourceFile)
    return false;
  const lower = sourceFile.toLowerCase();
  return lower.includes("/tests/") || lower.includes("/test/") || lower.endsWith("_test.py") || lower.endsWith(".test.ts") || lower.endsWith(".test.tsx") || lower.endsWith(".spec.ts") || lower.endsWith(".spec.tsx") || /(^|\/)test_[^/]+\.py$/.test(lower);
}
function byteLength(obj) {
  return textEncoder.encode(JSON.stringify(obj)).length;
}
var LANGUAGE_LABELS = {
  python: "Python",
  typescript: "TypeScript",
  javascript: "JavaScript",
  go: "Go",
  rust: "Rust",
  java: "Java/Kotlin",
  dart: "Dart",
  shell: "Shell",
  config: "Config/Docs",
  other: "Other"
};
function detectLanguage(sourceFile) {
  if (!sourceFile)
    return "other";
  const dot = sourceFile.lastIndexOf(".");
  if (dot < 0)
    return "other";
  const ext = sourceFile.slice(dot).toLowerCase();
  if (ext === ".py" || ext === ".pyw" || ext === ".pyi")
    return "python";
  if (ext === ".ts" || ext === ".tsx" || ext === ".mts" || ext === ".cts")
    return "typescript";
  if (ext === ".js" || ext === ".jsx" || ext === ".mjs" || ext === ".cjs")
    return "javascript";
  if (ext === ".go")
    return "go";
  if (ext === ".rs")
    return "rust";
  if (ext === ".java" || ext === ".kt" || ext === ".kts")
    return "java";
  if (ext === ".dart")
    return "dart";
  if (ext === ".sh" || ext === ".bash" || ext === ".zsh")
    return "shell";
  if (ext === ".yaml" || ext === ".yml" || ext === ".json" || ext === ".toml" || ext === ".md" || ext === ".mdx" || ext === ".xml" || ext === ".ini" || ext === ".cfg") {
    return "config";
  }
  return "other";
}
function detectTopFolder(sourceFile) {
  if (!sourceFile)
    return void 0;
  const slash = sourceFile.indexOf("/");
  return slash > 0 ? sourceFile.slice(0, slash) : "(root)";
}
function matchesFacet(node, language, folder) {
  if (language && node.language !== language)
    return false;
  if (folder && node.topFolder !== folder)
    return false;
  return true;
}
function pickDefaultFocusNodeId(nodes) {
  if (nodes.length === 0)
    return void 0;
  const bestIn = (candidates) => {
    let best;
    for (const n of candidates) {
      if (!best || n.degree > best.degree)
        best = n;
    }
    return best;
  };
  const primary = bestIn(nodes.filter((n) => n.fileType === "code" && n.language !== "config" && !n.isExternal && n.sourceFile !== "package.json" && !(n.sourceFile && n.sourceFile.startsWith("."))));
  if (primary)
    return primary.id;
  const codeFallback = bestIn(nodes.filter((n) => n.fileType === "code" && !n.isExternal));
  if (codeFallback)
    return codeFallback.id;
  return bestIn(nodes)?.id;
}
var GraphIndex = class _GraphIndex {
  workspaceId;
  workspaceName;
  graphPath;
  headCommit;
  error;
  loaded;
  builtAtCommit;
  graphifyVersion;
  schemaVersion;
  nodes = [];
  edges = [];
  nodesById = /* @__PURE__ */ new Map();
  outgoingById = /* @__PURE__ */ new Map();
  incomingById = /* @__PURE__ */ new Map();
  nodesByFile = /* @__PURE__ */ new Map();
  nodesByCommunity = /* @__PURE__ */ new Map();
  communityLabels = /* @__PURE__ */ new Map();
  graphifyCommunityNames = /* @__PURE__ */ new Map();
  communityColors = /* @__PURE__ */ new Map();
  rawAnalysisRef;
  availableLanguages = [];
  availableFolders = [];
  summaryCache;
  constructor(rawGraph, rawAnalysis, options) {
    this.workspaceId = options.workspaceId;
    this.workspaceName = options.workspaceName;
    this.graphPath = options.graphPath;
    this.headCommit = options.headCommit ?? null;
    this.error = options.error;
    this.loaded = Boolean(rawGraph && !options.error);
    this.rawAnalysisRef = rawAnalysis;
    this.builtAtCommit = rawGraph?.built_at_commit ?? null;
    this.graphifyVersion = rawGraph?.graph?.graphify_version ?? null;
    this.schemaVersion = rawGraph?.graph?.schema_version ?? null;
    if (!rawGraph) {
      this.summaryCache = this.buildEmptySummary();
      return;
    }
    this.ingest(rawGraph, rawAnalysis);
    this.computeFacets();
    this.computeMacroLayout();
    this.summaryCache = this.buildSummary(rawAnalysis);
  }
  static fromDirectory(repoDir, workspaceId, workspaceName, relativeGraphPath = "graphify-out/graph.json") {
    const loaded = loadGraphifyFromDir(repoDir, relativeGraphPath);
    return new _GraphIndex(loaded.rawGraph, loaded.rawAnalysis, {
      workspaceId,
      workspaceName,
      graphPath: loaded.graphPath,
      headCommit: loaded.headCommit,
      error: loaded.error
    });
  }
  static fromRawText(rawGraphText, rawAnalysisText, options) {
    const parsed = parseGraphifyJson(rawGraphText, rawAnalysisText);
    return new _GraphIndex(parsed.rawGraph, parsed.rawAnalysis, {
      ...options,
      error: parsed.error ?? options.error
    });
  }
  buildEmptySummary() {
    return {
      workspaceId: this.workspaceId,
      workspaceName: this.workspaceName,
      graphPath: this.graphPath,
      loaded: false,
      error: this.error ?? "Graph not loaded",
      freshness: {
        builtAtCommit: this.builtAtCommit,
        headCommit: this.headCommit,
        isStale: false,
        graphifyVersion: this.graphifyVersion,
        schemaVersion: this.schemaVersion
      },
      stats: {
        nodes: 0,
        links: 0,
        communities: 0,
        files: 0,
        extractedLinks: 0,
        inferredLinks: 0,
        relations: {},
        fileTypes: {}
      },
      communities: [],
      gods: [],
      cycles: [],
      surprises: [],
      superGraphThresholdExceeded: false,
      availableLanguages: [],
      availableFolders: []
    };
  }
  ingest(rawGraph, rawAnalysis) {
    const rawNodes = rawGraph.nodes ?? [];
    for (const rn of rawNodes) {
      if (!rn || typeof rn.id !== "string")
        continue;
      if (this.nodesById.has(rn.id))
        continue;
      const community = rn.community !== void 0 && rn.community !== null ? String(rn.community) : "unassigned";
      const sourceFile = rn.source_file ? normalizePath(rn.source_file) : void 0;
      if (typeof rn.community_name === "string" && rn.community_name.trim() && !this.graphifyCommunityNames.has(community)) {
        this.graphifyCommunityNames.set(community, rn.community_name.trim());
      }
      const indexed = {
        id: rn.id,
        label: rn.label || rn.id,
        normLabel: (rn.norm_label || rn.label || rn.id).toLowerCase(),
        community,
        fileType: rn.file_type || "code",
        language: detectLanguage(sourceFile),
        topFolder: detectTopFolder(sourceFile),
        sourceFile,
        sourceLocation: rn.source_location,
        line: parseSourceLine(rn.source_location),
        isExternal: Boolean(rn.external),
        isCallable: Boolean(rn._callable || rn._callable_class),
        inDegree: 0,
        outDegree: 0,
        degree: 0,
        x: 0,
        y: 0
      };
      this.nodes.push(indexed);
      this.nodesById.set(indexed.id, indexed);
      this.outgoingById.set(indexed.id, []);
      this.incomingById.set(indexed.id, []);
      if (sourceFile) {
        const list = this.nodesByFile.get(sourceFile) ?? [];
        list.push(indexed);
        this.nodesByFile.set(sourceFile, list);
      }
      const commList = this.nodesByCommunity.get(community) ?? [];
      commList.push(indexed);
      this.nodesByCommunity.set(community, commList);
    }
    const rawLinks = rawGraph.links ?? [];
    let edgeSeq = 0;
    for (const rl of rawLinks) {
      if (!rl || !this.nodesById.has(rl.source) || !this.nodesById.has(rl.target))
        continue;
      const edge = {
        id: `e${edgeSeq++}`,
        source: rl.source,
        target: rl.target,
        relation: rl.relation || "related",
        confidence: normalizeConfidence(rl.confidence),
        sourceFile: rl.source_file ? normalizePath(rl.source_file) : void 0,
        sourceLocation: rl.source_location,
        context: rl.context,
        weight: typeof rl.weight === "number" && Number.isFinite(rl.weight) ? rl.weight : 1
      };
      this.edges.push(edge);
      this.outgoingById.get(edge.source)?.push(edge);
      this.incomingById.get(edge.target)?.push(edge);
      const sNode = this.nodesById.get(edge.source);
      const tNode = this.nodesById.get(edge.target);
      sNode.outDegree += 1;
      sNode.degree += 1;
      tNode.inDegree += 1;
      tNode.degree += 1;
    }
    const commKeys = Array.from(this.nodesByCommunity.keys()).sort((a, b) => {
      const na = Number(a);
      const nb = Number(b);
      if (Number.isFinite(na) && Number.isFinite(nb))
        return na - nb;
      return a.localeCompare(b);
    });
    commKeys.forEach((cid, idx) => {
      this.communityColors.set(cid, communityColor(cid, idx));
      const members = this.nodesByCommunity.get(cid) ?? [];
      this.communityLabels.set(cid, this.deriveCommunityLabel(cid, members, rawAnalysis));
    });
  }
  computeFacets() {
    const langCounts = /* @__PURE__ */ new Map();
    const folderCounts = /* @__PURE__ */ new Map();
    for (const n of this.nodes) {
      langCounts.set(n.language, (langCounts.get(n.language) ?? 0) + 1);
      if (n.topFolder) {
        folderCounts.set(n.topFolder, (folderCounts.get(n.topFolder) ?? 0) + 1);
      }
    }
    this.availableLanguages.splice(0, this.availableLanguages.length, ...Array.from(langCounts.entries()).sort((a, b) => b[1] - a[1]).map(([id, count]) => ({
      id,
      label: LANGUAGE_LABELS[id] ?? id,
      count
    })));
    const folderRank = (name) => {
      if (name === "(root)")
        return 2;
      if (name.startsWith(".") || name.startsWith("_"))
        return 1;
      return 0;
    };
    this.availableFolders.splice(0, this.availableFolders.length, ...Array.from(folderCounts.entries()).sort((a, b) => folderRank(a[0]) - folderRank(b[0]) || b[1] - a[1]).slice(0, 16).map(([id, count]) => ({
      id,
      label: id === "(root)" ? "(root)" : `${id}/`,
      count
    })));
  }
  deriveCommunityLabel(cid, members, _rawAnalysis) {
    const graphifyName = this.graphifyCommunityNames.get(cid);
    if (graphifyName && !/^Community \d+$/.test(graphifyName))
      return graphifyName;
    if (members.length === 0)
      return `Community ${cid}`;
    const dirCounts = /* @__PURE__ */ new Map();
    for (const n of members) {
      if (!n.sourceFile)
        continue;
      const parts = n.sourceFile.split("/");
      const key = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : parts[0];
      dirCounts.set(key, (dirCounts.get(key) ?? 0) + 1);
    }
    let bestDir = "";
    let bestCount = 0;
    for (const [dir, count] of dirCounts.entries()) {
      if (count > bestCount) {
        bestDir = dir;
        bestCount = count;
      }
    }
    if (bestDir) {
      return `C${cid}: ${bestDir}`;
    }
    const top = [...members].sort((a, b) => b.degree - a.degree)[0];
    return top ? `C${cid}: ${top.label}` : `Community ${cid}`;
  }
  computeMacroLayout() {
    if (this.nodes.length === 0)
      return;
    const commIds = Array.from(this.nodesByCommunity.keys()).sort();
    const commCount = Math.max(1, commIds.length);
    const goldenAngle = 2.399963229728653;
    const commCenters = /* @__PURE__ */ new Map();
    if (commCount <= 6) {
      const ringRadius = Math.max(260, commCount * 85);
      commIds.forEach((cid, i) => {
        const angle = 2 * Math.PI * i / commCount;
        commCenters.set(cid, {
          cx: Math.cos(angle) * ringRadius,
          cy: Math.sin(angle) * ringRadius
        });
      });
    } else {
      const spiralSpacing = 260;
      commIds.forEach((cid, i) => {
        const angle = i * goldenAngle;
        const r = i === 0 ? 0 : spiralSpacing * Math.sqrt(i + 0.5);
        commCenters.set(cid, {
          cx: Math.cos(angle) * r,
          cy: Math.sin(angle) * r
        });
      });
    }
    if (commCount > 2 && commCount <= 400) {
      const cg = new Graph({ multi: false, allowSelfLoops: false, type: "undirected" });
      const nodeToComm = /* @__PURE__ */ new Map();
      for (const n of this.nodes) {
        nodeToComm.set(n.id, n.community);
      }
      for (const cid of commIds) {
        const center = commCenters.get(cid);
        const count = this.nodesByCommunity.get(cid)?.length ?? 1;
        cg.addNode(cid, {
          x: center.cx,
          y: center.cy,
          size: 4 + Math.sqrt(count) * 1.5
        });
      }
      for (const e of this.edges) {
        const sc = nodeToComm.get(e.source);
        const tc = nodeToComm.get(e.target);
        if (!sc || !tc || sc === tc)
          continue;
        if (cg.hasEdge(sc, tc)) {
          const prev = cg.getEdgeAttribute(sc, tc, "weight") ?? 1;
          cg.setEdgeAttribute(sc, tc, "weight", prev + e.weight);
        } else {
          cg.addEdge(sc, tc, { weight: e.weight });
        }
      }
      const cPos = (0, import_graphology_layout_forceatlas2.default)(cg, {
        iterations: 50,
        settings: {
          gravity: 0.6,
          scalingRatio: 45,
          strongGravityMode: false,
          barnesHutOptimize: commCount > 80,
          slowDown: 2
        }
      });
      for (const cid of commIds) {
        const p = cPos[cid];
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
          commCenters.set(cid, { cx: p.x, cy: p.y });
        }
      }
    }
    for (const cid of commIds) {
      const center = commCenters.get(cid);
      const members = [...this.nodesByCommunity.get(cid) ?? []].sort((a, b) => b.degree - a.degree);
      const spread = Math.max(70, Math.sqrt(members.length) * 26);
      members.forEach((n, idx) => {
        const theta = idx * goldenAngle;
        const r = idx === 0 ? 0 : spread * Math.sqrt((idx + 1) / members.length);
        n.x = Math.round((center.cx + Math.cos(theta) * r) * 100) / 100;
        n.y = Math.round((center.cy + Math.sin(theta) * r) * 100) / 100;
      });
    }
    if (this.nodes.length <= 2500) {
      const g = new Graph({ multi: false, allowSelfLoops: false, type: "undirected" });
      for (const n of this.nodes) {
        g.addNode(n.id, { x: n.x, y: n.y, size: 1 + Math.log1p(n.degree) });
      }
      for (const e of this.edges) {
        if (e.source === e.target)
          continue;
        if (!g.hasEdge(e.source, e.target)) {
          g.addEdge(e.source, e.target, { weight: e.weight });
        }
      }
      const positions = (0, import_graphology_layout_forceatlas2.default)(g, {
        iterations: this.nodes.length > 1200 ? 25 : 45,
        settings: {
          gravity: 0.4,
          scalingRatio: 4,
          strongGravityMode: false,
          barnesHutOptimize: this.nodes.length > 350,
          slowDown: 2
        }
      });
      for (const n of this.nodes) {
        const p = positions[n.id];
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
          n.x = Math.round(p.x * 100) / 100;
          n.y = Math.round(p.y * 100) / 100;
        }
      }
    }
  }
  buildSummary(rawAnalysis, filter) {
    const hasFilter = Boolean(filter?.language || filter?.folder);
    const activeNodes = hasFilter ? this.nodes.filter((n) => matchesFacet(n, filter?.language, filter?.folder)) : this.nodes;
    const activeNodeSet = hasFilter ? new Set(activeNodes.map((n) => n.id)) : null;
    const activeEdges = activeNodeSet ? this.edges.filter((e) => activeNodeSet.has(e.source) && activeNodeSet.has(e.target)) : this.edges;
    const relations = {};
    const fileTypes = {};
    const fileSetAll = /* @__PURE__ */ new Set();
    const commMap = /* @__PURE__ */ new Map();
    let extractedLinks = 0;
    let inferredLinks = 0;
    for (const n of activeNodes) {
      fileTypes[n.fileType] = (fileTypes[n.fileType] ?? 0) + 1;
      if (n.sourceFile)
        fileSetAll.add(n.sourceFile);
      const list = commMap.get(n.community) ?? [];
      list.push(n);
      commMap.set(n.community, list);
    }
    for (const e of activeEdges) {
      relations[e.relation] = (relations[e.relation] ?? 0) + 1;
      if (e.confidence === "INFERRED")
        inferredLinks += 1;
      else
        extractedLinks += 1;
    }
    const communities = [];
    for (const [cid, members] of commMap.entries()) {
      const fileSet = /* @__PURE__ */ new Set();
      for (const m of members) {
        if (m.sourceFile)
          fileSet.add(m.sourceFile);
      }
      let cohesion = !hasFilter ? rawAnalysis?.cohesion?.[cid] : void 0;
      if (typeof cohesion !== "number" || !Number.isFinite(cohesion)) {
        cohesion = this.computeCommunityCohesion(cid, members);
      }
      const topNodes = [...members].sort((a, b) => b.degree - a.degree).slice(0, 4).map((m) => ({ id: m.id, label: m.label, degree: m.degree }));
      communities.push({
        id: cid,
        label: this.communityLabels.get(cid) ?? `Community ${cid}`,
        nodeCount: members.length,
        fileCount: fileSet.size,
        cohesion,
        topNodes,
        color: this.communityColors.get(cid) ?? "#38bdf8"
      });
    }
    communities.sort((a, b) => b.nodeCount - a.nodeCount);
    const godPool = [...activeNodes].sort((a, b) => b.degree - a.degree);
    const gods = (!hasFilter && rawAnalysis?.gods && rawAnalysis.gods.length > 0 ? rawAnalysis.gods.map((g) => {
      const node = this.nodesById.get(g.id);
      const item = {
        id: g.id,
        label: g.label || node?.label || g.id,
        degree: g.degree,
        community: node?.community ?? "unassigned"
      };
      if (node?.fileType)
        item.fileType = node.fileType;
      if (node?.sourceFile)
        item.sourceFile = node.sourceFile;
      if (node?.sourceLocation)
        item.sourceLocation = node.sourceLocation;
      return item;
    }) : godPool.slice(0, 12).map((n) => {
      const item = {
        id: n.id,
        label: n.label,
        degree: n.degree,
        community: n.community,
        fileType: n.fileType
      };
      if (n.sourceFile)
        item.sourceFile = n.sourceFile;
      if (n.sourceLocation)
        item.sourceLocation = n.sourceLocation;
      return item;
    })).slice(0, 12);
    const surprises = (!hasFilter && rawAnalysis?.surprises && rawAnalysis.surprises.length > 0 ? rawAnalysis.surprises.map((s) => {
      const item = {
        source: s.source,
        target: s.target,
        sourceFiles: s.source_files ?? [],
        relation: s.relation ?? "uses",
        confidence: s.confidence ?? "INFERRED",
        why: s.why ?? "Cross-community inferred edge"
      };
      const sid = this.findIdByLabel(s.source);
      const tid = this.findIdByLabel(s.target);
      if (sid)
        item.sourceId = sid;
      if (tid)
        item.targetId = tid;
      return item;
    }) : this.computeFallbackSurprises(activeNodeSet)).slice(0, 20);
    const cycles = this.detectFileCycles(5, 20, activeNodeSet);
    const isStale = Boolean(this.builtAtCommit && this.headCommit && this.builtAtCommit !== this.headCommit);
    const defaultFocusNodeId = pickDefaultFocusNodeId(activeNodes);
    const summary = {
      workspaceId: this.workspaceId,
      workspaceName: this.workspaceName,
      graphPath: this.graphPath,
      loaded: true,
      freshness: {
        builtAtCommit: this.builtAtCommit,
        headCommit: this.headCommit,
        isStale,
        graphifyVersion: this.graphifyVersion,
        schemaVersion: this.schemaVersion
      },
      stats: {
        nodes: activeNodes.length,
        links: activeEdges.length,
        communities: communities.length,
        files: hasFilter ? fileSetAll.size : this.nodesByFile.size,
        extractedLinks,
        inferredLinks,
        relations,
        fileTypes
      },
      communities: communities.slice(0, 150),
      gods,
      cycles,
      surprises,
      superGraphThresholdExceeded: activeNodes.length > SUPERGRAPH_NODE_THRESHOLD,
      availableLanguages: this.availableLanguages,
      availableFolders: this.availableFolders
    };
    if (defaultFocusNodeId)
      summary.defaultFocusNodeId = defaultFocusNodeId;
    if (hasFilter) {
      const activeFilter = {};
      if (filter?.language)
        activeFilter.language = filter.language;
      if (filter?.folder)
        activeFilter.folder = filter.folder;
      summary.activeFilter = activeFilter;
    }
    return summary;
  }
  findIdByLabel(label) {
    const clean = label.toLowerCase();
    for (const n of this.nodes) {
      if (n.label.toLowerCase() === clean)
        return n.id;
    }
    return void 0;
  }
  computeCommunityCohesion(cid, members) {
    if (members.length <= 1)
      return 1;
    let internal = 0;
    let incident = 0;
    for (const m of members) {
      for (const e of this.outgoingById.get(m.id) ?? []) {
        incident += 1;
        if (this.nodesById.get(e.target)?.community === cid) {
          internal += 1;
        }
      }
    }
    return incident === 0 ? 0 : Math.round(internal / incident * 1e3) / 1e3;
  }
  computeFallbackSurprises(allowedNodes) {
    const out = [];
    for (const e of this.edges) {
      if (e.confidence !== "INFERRED")
        continue;
      if (allowedNodes && (!allowedNodes.has(e.source) || !allowedNodes.has(e.target)))
        continue;
      const s = this.nodesById.get(e.source);
      const t = this.nodesById.get(e.target);
      if (!s || !t || s.community === t.community)
        continue;
      out.push({
        source: s.label,
        target: t.label,
        sourceId: s.id,
        targetId: t.id,
        sourceFiles: [s.sourceFile, t.sourceFile].filter((v) => Boolean(v)),
        relation: e.relation,
        confidence: e.confidence,
        why: "inferred cross-community bridge"
      });
      if (out.length >= 15)
        break;
    }
    return out;
  }
  detectFileCycles(maxLength = 5, top = 20, allowedNodes) {
    const adj = /* @__PURE__ */ new Map();
    for (const e of this.edges) {
      if (e.relation !== "imports" && e.relation !== "imports_from")
        continue;
      if (allowedNodes && (!allowedNodes.has(e.source) || !allowedNodes.has(e.target)))
        continue;
      const sf = this.nodesById.get(e.source)?.sourceFile;
      const tf = this.nodesById.get(e.target)?.sourceFile;
      if (!sf || !tf || sf === tf)
        continue;
      const set = adj.get(sf) ?? /* @__PURE__ */ new Set();
      set.add(tf);
      adj.set(sf, set);
    }
    const seenKeys = /* @__PURE__ */ new Set();
    const cycles = [];
    const nodes = Array.from(adj.keys()).sort();
    const canonicalKey = (cycle) => {
      let minIdx = 0;
      for (let i = 1; i < cycle.length; i += 1) {
        if (cycle[i] < cycle[minIdx])
          minIdx = i;
      }
      const rotated = [...cycle.slice(minIdx), ...cycle.slice(0, minIdx)];
      return rotated.join(" -> ");
    };
    const dfs = (start, curr, path8, visited) => {
      if (cycles.length >= top)
        return;
      const neighbors = adj.get(curr);
      if (!neighbors)
        return;
      for (const next of neighbors) {
        if (next === start && path8.length >= 2) {
          const key = canonicalKey(path8);
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            cycles.push({ files: [...path8, start], length: path8.length });
          }
          continue;
        }
        if (!visited.has(next) && next > start && path8.length < maxLength) {
          visited.add(next);
          path8.push(next);
          dfs(start, next, path8, visited);
          path8.pop();
          visited.delete(next);
        }
      }
    };
    for (const start of nodes) {
      if (cycles.length >= top)
        break;
      dfs(start, start, [start], /* @__PURE__ */ new Set([start]));
    }
    return cycles.sort((a, b) => a.length - b.length);
  }
  getSummary(filter) {
    if (!this.loaded || !filter?.language && !filter?.folder) {
      return this.summaryCache;
    }
    return this.buildSummary(this.rawAnalysisRef, filter);
  }
  getMacroPage(req = {}) {
    const commFilter = req.communityIds?.length ? new Set(req.communityIds) : null;
    const includeInferred = req.includeInferred !== false;
    const includeRationale = req.includeRationale !== false;
    const includeExternal = req.includeExternal !== false;
    const query = req.search?.trim().toLowerCase() ?? "";
    const hasNarrowFilter = Boolean(commFilter) || Boolean(query);
    const filteredNodes = this.nodes.filter((n) => {
      if (!matchesFacet(n, req.language, req.folder))
        return false;
      if (commFilter && !commFilter.has(n.community))
        return false;
      if (!includeRationale && n.fileType === "rationale")
        return false;
      if (!includeExternal && n.isExternal)
        return false;
      if (query && !n.normLabel.includes(query) && !(n.sourceFile && n.sourceFile.toLowerCase().includes(query))) {
        return false;
      }
      return true;
    });
    const nodeSet = new Set(filteredNodes.map((n) => n.id));
    const filteredEdges = this.edges.filter((e) => {
      if (!includeInferred && e.confidence === "INFERRED")
        return false;
      return nodeSet.has(e.source) && nodeSet.has(e.target);
    });
    if (filteredNodes.length > SUPERGRAPH_NODE_THRESHOLD && !hasNarrowFilter) {
      return this.buildSuperGraphPage(filteredNodes, filteredEdges);
    }
    const compactNodes = filteredNodes.map((n) => {
      const item = {
        id: n.id,
        l: n.label,
        c: n.community,
        t: n.fileType,
        d: n.degree,
        x: n.x,
        y: n.y
      };
      if (n.sourceFile)
        item.f = n.sourceFile;
      if (n.line)
        item.s = n.line;
      if (n.isExternal)
        item.ext = true;
      return item;
    });
    const compactEdges = filteredEdges.map((e) => {
      const item = {
        s: e.source,
        t: e.target,
        r: e.relation
      };
      if (e.confidence === "INFERRED")
        item.inf = 1;
      if (e.weight !== 1)
        item.w = e.weight;
      return item;
    });
    const nodeLimit = Math.max(50, Math.min(req.limit ?? 600, 1500));
    const cursorParts = (req.cursor ?? "n:0").split(":");
    const phase = cursorParts[0] === "e" ? "e" : "n";
    const offset = Math.max(0, Number.parseInt(cursorParts[1] ?? "0", 10) || 0);
    const pagesCountEstimate = Math.max(1, Math.ceil(compactNodes.length / nodeLimit) + Math.ceil(compactEdges.length / 2500));
    const outNodes = [];
    const outEdges = [];
    let nextCursor = null;
    let pageIndex = 0;
    if (phase === "n") {
      pageIndex = Math.floor(offset / nodeLimit);
      let idx = offset;
      while (idx < compactNodes.length && outNodes.length < nodeLimit) {
        outNodes.push(compactNodes[idx]);
        if (outNodes.length % 50 === 0 && byteLength({ nodes: outNodes, edges: [] }) > MAX_PAGE_BYTES) {
          outNodes.pop();
          break;
        }
        idx += 1;
      }
      if (idx < compactNodes.length) {
        nextCursor = `n:${idx}`;
      } else if (compactEdges.length > 0) {
        let eIdx = 0;
        while (eIdx < compactEdges.length) {
          outEdges.push(compactEdges[eIdx]);
          if (outEdges.length % 100 === 0 && byteLength({ nodes: outNodes, edges: outEdges }) > MAX_PAGE_BYTES) {
            outEdges.pop();
            break;
          }
          eIdx += 1;
        }
        nextCursor = eIdx < compactEdges.length ? `e:${eIdx}` : null;
      }
    } else {
      const nodePages = Math.max(1, Math.ceil(compactNodes.length / nodeLimit));
      pageIndex = nodePages + Math.floor(offset / 2500);
      let eIdx = offset;
      while (eIdx < compactEdges.length) {
        outEdges.push(compactEdges[eIdx]);
        if (outEdges.length % 100 === 0 && byteLength({ nodes: [], edges: outEdges }) > MAX_PAGE_BYTES) {
          outEdges.pop();
          break;
        }
        eIdx += 1;
      }
      nextCursor = eIdx < compactEdges.length ? `e:${eIdx}` : null;
    }
    return {
      mode: "full",
      page: pageIndex,
      totalPages: Math.max(pageIndex + (nextCursor ? 2 : 1), pagesCountEstimate),
      nextCursor,
      nodes: outNodes,
      edges: outEdges,
      totalNodes: compactNodes.length,
      totalEdges: compactEdges.length
    };
  }
  buildSuperGraphPage(activeNodes = this.nodes, activeEdges = this.edges) {
    const commCounts = /* @__PURE__ */ new Map();
    for (const n of activeNodes) {
      commCounts.set(n.community, (commCounts.get(n.community) ?? 0) + 1);
    }
    const communities = Array.from(commCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 150).map(([cid, count]) => ({
      id: cid,
      label: this.communityLabels.get(cid) ?? `Community ${cid}`,
      nodeCount: count
    }));
    const includedIds = new Set(communities.map((c) => c.id));
    const nodes = communities.map((c, idx) => {
      const theta = idx * 2.399963229728653;
      const r = idx === 0 ? 0 : 90 * Math.sqrt(idx);
      return {
        id: `community:${c.id}`,
        l: c.label,
        c: c.id,
        t: "community",
        d: c.nodeCount,
        x: Math.round(Math.cos(theta) * r * 100) / 100,
        y: Math.round(Math.sin(theta) * r * 100) / 100
      };
    });
    const pairMap = /* @__PURE__ */ new Map();
    for (const e of activeEdges) {
      const sc = this.nodesById.get(e.source)?.community;
      const tc = this.nodesById.get(e.target)?.community;
      if (!sc || !tc || sc === tc || !includedIds.has(sc) || !includedIds.has(tc))
        continue;
      const key = `${sc}->${tc}`;
      const existing = pairMap.get(key);
      if (existing) {
        existing.w += 1;
        if (e.confidence === "INFERRED")
          existing.inf = true;
      } else {
        pairMap.set(key, {
          s: `community:${sc}`,
          t: `community:${tc}`,
          w: 1,
          inf: e.confidence === "INFERRED"
        });
      }
    }
    const sortedEdges = Array.from(pairMap.values()).sort((a, b) => b.w - a.w);
    const edges = [];
    for (const p of sortedEdges) {
      const edge = { s: p.s, t: p.t, r: "bridges", w: p.w };
      if (p.inf)
        edge.inf = 1;
      edges.push(edge);
      if (edges.length % 100 === 0 && byteLength({ nodes, edges }) > MAX_PAGE_BYTES) {
        edges.pop();
        break;
      }
    }
    return {
      mode: "supergraph",
      page: 0,
      totalPages: 1,
      nextCursor: null,
      nodes,
      edges,
      totalNodes: nodes.length,
      totalEdges: edges.length
    };
  }
  getSubgraph(req) {
    const depth = Math.max(1, Math.min(req.depth ?? 2, 3));
    const maxNodes = Math.max(10, Math.min(req.maxNodes ?? 120, 250));
    const includeInferred = req.includeInferred !== false;
    const relationFilter = req.relations?.length ? new Set(req.relations) : null;
    const hasFacetFilter = Boolean(req.language || req.folder);
    const edgeAllowed = (e) => {
      if (!includeInferred && e.confidence === "INFERRED")
        return false;
      if (relationFilter && !relationFilter.has(e.relation))
        return false;
      return true;
    };
    const roleMap = /* @__PURE__ */ new Map();
    if (req.mode === "community") {
      const cid = req.communityId ?? this.summaryCache.communities[0]?.id;
      const members = [...this.nodesByCommunity.get(cid ?? "") ?? []].filter((m) => matchesFacet(m, req.language, req.folder)).sort((a, b) => b.degree - a.degree);
      const selected = members.slice(0, maxNodes);
      for (const m of selected) {
        roleMap.set(m.id, { role: "member", hop: 0 });
      }
      for (const m of selected) {
        if (roleMap.size >= maxNodes)
          break;
        for (const e of this.outgoingById.get(m.id) ?? []) {
          if (!edgeAllowed(e))
            continue;
          if (!roleMap.has(e.target) && roleMap.size < maxNodes) {
            roleMap.set(e.target, { role: "bridge", hop: 1 });
          }
        }
      }
      return this.materializeSubgraph("community", void 0, roleMap, edgeAllowed, members.length > selected.length, members.length);
    }
    const filteredPool = hasFacetFilter ? this.nodes.filter((n) => matchesFacet(n, req.language, req.folder)) : this.nodes;
    const focusId = req.nodeId ?? pickDefaultFocusNodeId(filteredPool) ?? this.summaryCache.defaultFocusNodeId ?? this.summaryCache.gods[0]?.id ?? this.nodes[0]?.id;
    if (!focusId || !this.nodesById.has(focusId)) {
      return { mode: req.mode, nodes: [], edges: [], truncated: false, totalMatched: 0 };
    }
    const neighborAllowed = (id) => {
      if (!hasFacetFilter)
        return true;
      const node = this.nodesById.get(id);
      return Boolean(node && matchesFacet(node, req.language, req.folder));
    };
    if (req.mode === "path") {
      const targetId = req.targetNodeId;
      if (!targetId || !this.nodesById.has(targetId)) {
        roleMap.set(focusId, { role: "focus", hop: 0 });
        return this.materializeSubgraph("path", focusId, roleMap, edgeAllowed, false, 1);
      }
      const g = new Graph({ multi: false, allowSelfLoops: false, type: "undirected" });
      for (const n of this.nodes)
        g.addNode(n.id);
      for (const e of this.edges) {
        if (!edgeAllowed(e) || e.source === e.target)
          continue;
        if (!g.hasEdge(e.source, e.target))
          g.addEdge(e.source, e.target);
      }
      const pathIds = (0, import_graphology_shortest_path.bidirectional)(g, focusId, targetId);
      if (pathIds && pathIds.length > 0) {
        pathIds.forEach((id, idx) => {
          roleMap.set(id, {
            role: idx === 0 ? "focus" : idx === pathIds.length - 1 ? "callee" : "bridge",
            hop: idx
          });
        });
      } else {
        roleMap.set(focusId, { role: "focus", hop: 0 });
        roleMap.set(targetId, { role: "callee", hop: 1 });
      }
      return this.materializeSubgraph("path", focusId, roleMap, edgeAllowed, false, roleMap.size);
    }
    roleMap.set(focusId, { role: "focus", hop: 0 });
    const revQueue = [{ id: focusId, hop: 0 }];
    const revSeen = /* @__PURE__ */ new Set([focusId]);
    while (revQueue.length > 0 && roleMap.size < maxNodes) {
      const curr = revQueue.shift();
      if (curr.hop >= depth)
        continue;
      for (const e of this.incomingById.get(curr.id) ?? []) {
        if (!edgeAllowed(e))
          continue;
        if (!neighborAllowed(e.source))
          continue;
        if (revSeen.has(e.source))
          continue;
        revSeen.add(e.source);
        const srcNode = this.nodesById.get(e.source);
        const role = req.mode === "blast" ? "affected" : isTestFile(srcNode?.sourceFile) ? "test" : "caller";
        if (!roleMap.has(e.source)) {
          roleMap.set(e.source, { role, hop: curr.hop + 1 });
        }
        revQueue.push({ id: e.source, hop: curr.hop + 1 });
        if (roleMap.size >= maxNodes)
          break;
      }
    }
    if (req.mode === "ego") {
      const fwdQueue = [{ id: focusId, hop: 0 }];
      const fwdSeen = /* @__PURE__ */ new Set([focusId]);
      while (fwdQueue.length > 0 && roleMap.size < maxNodes) {
        const curr = fwdQueue.shift();
        if (curr.hop >= depth)
          continue;
        for (const e of this.outgoingById.get(curr.id) ?? []) {
          if (!edgeAllowed(e))
            continue;
          if (!neighborAllowed(e.target))
            continue;
          if (fwdSeen.has(e.target))
            continue;
          fwdSeen.add(e.target);
          const dstNode = this.nodesById.get(e.target);
          const role = isTestFile(dstNode?.sourceFile) ? "test" : "callee";
          if (!roleMap.has(e.target)) {
            roleMap.set(e.target, { role, hop: curr.hop + 1 });
          }
          fwdQueue.push({ id: e.target, hop: curr.hop + 1 });
          if (roleMap.size >= maxNodes)
            break;
        }
      }
    }
    return this.materializeSubgraph(req.mode, focusId, roleMap, edgeAllowed, roleMap.size >= maxNodes, roleMap.size);
  }
  materializeSubgraph(mode, focusId, roleMap, edgeAllowed, truncated, totalMatched) {
    const nodes = [];
    for (const [id, meta] of roleMap.entries()) {
      const n = this.nodesById.get(id);
      if (!n)
        continue;
      const nodeItem = {
        id: n.id,
        label: n.label,
        community: n.community,
        fileType: n.fileType,
        degree: n.degree,
        inDegree: n.inDegree,
        outDegree: n.outDegree,
        role: meta.role,
        hop: meta.hop,
        isExternal: n.isExternal
      };
      if (n.sourceFile)
        nodeItem.sourceFile = n.sourceFile;
      if (n.sourceLocation)
        nodeItem.sourceLocation = n.sourceLocation;
      nodes.push(nodeItem);
    }
    const edges = [];
    for (const e of this.edges) {
      if (!edgeAllowed(e))
        continue;
      if (!roleMap.has(e.source) || !roleMap.has(e.target))
        continue;
      const edgeItem = {
        id: e.id,
        source: e.source,
        target: e.target,
        relation: e.relation,
        confidence: e.confidence,
        weight: e.weight
      };
      if (e.sourceFile)
        edgeItem.sourceFile = e.sourceFile;
      if (e.sourceLocation)
        edgeItem.sourceLocation = e.sourceLocation;
      if (e.context)
        edgeItem.context = e.context;
      edges.push(edgeItem);
    }
    const result = { mode, nodes, edges, truncated, totalMatched };
    if (focusId)
      result.focusId = focusId;
    return result;
  }
  getNodeDetail(id) {
    const n = this.nodesById.get(id);
    if (!n)
      return null;
    const groupLinks = (links, pickPeerId) => {
      const grouped = {};
      for (const e of links) {
        const peer = this.nodesById.get(pickPeerId(e));
        if (!peer)
          continue;
        const list = grouped[e.relation] ?? [];
        const ref = {
          id: peer.id,
          label: peer.label,
          confidence: e.confidence
        };
        if (peer.sourceFile)
          ref.sourceFile = peer.sourceFile;
        if (peer.sourceLocation)
          ref.sourceLocation = peer.sourceLocation;
        if (e.context)
          ref.context = e.context;
        list.push(ref);
        grouped[e.relation] = list;
      }
      return grouped;
    };
    const detail = {
      id: n.id,
      label: n.label,
      community: n.community,
      communityLabel: this.communityLabels.get(n.community) ?? `Community ${n.community}`,
      fileType: n.fileType,
      degree: n.degree,
      isExternal: n.isExternal,
      isCallable: n.isCallable,
      incoming: groupLinks(this.incomingById.get(n.id) ?? [], (e) => e.source),
      outgoing: groupLinks(this.outgoingById.get(n.id) ?? [], (e) => e.target)
    };
    if (n.sourceFile)
      detail.sourceFile = n.sourceFile;
    if (n.sourceLocation)
      detail.sourceLocation = n.sourceLocation;
    if (n.line !== void 0)
      detail.line = n.line;
    return detail;
  }
  search(req) {
    const q = (req.query ?? "").trim().toLowerCase();
    const limit = Math.max(1, Math.min(req.limit ?? 30, 100));
    const scored = [];
    for (const n of this.nodes) {
      if (!matchesFacet(n, req.language, req.folder))
        continue;
      if (req.communityId && n.community !== req.communityId)
        continue;
      if (req.fileType && n.fileType !== req.fileType)
        continue;
      let score = 0;
      if (!q) {
        score = n.degree;
      } else if (n.normLabel === q) {
        score = 1e3 + n.degree;
      } else if (n.normLabel.startsWith(q)) {
        score = 500 + n.degree;
      } else if (n.normLabel.includes(q)) {
        score = 200 + n.degree;
      } else if (n.sourceFile && n.sourceFile.toLowerCase().includes(q)) {
        score = 100 + n.degree;
      } else {
        continue;
      }
      const hit = {
        id: n.id,
        label: n.label,
        community: n.community,
        fileType: n.fileType,
        degree: n.degree,
        score
      };
      if (n.sourceFile)
        hit.sourceFile = n.sourceFile;
      if (n.sourceLocation)
        hit.sourceLocation = n.sourceLocation;
      scored.push(hit);
    }
    scored.sort((a, b) => b.score - a.score);
    return {
      hits: scored.slice(0, limit),
      total: scored.length
    };
  }
  findNodeAtLocation(sourceFile, line) {
    const norm = normalizePath(sourceFile);
    let candidates = this.nodesByFile.get(norm);
    if (!candidates || candidates.length === 0) {
      for (const [fileKey, list] of this.nodesByFile.entries()) {
        if (norm.endsWith("/" + fileKey) || norm === fileKey) {
          candidates = list;
          break;
        }
      }
    }
    if (!candidates || candidates.length === 0)
      return null;
    if (typeof line !== "number" || !Number.isFinite(line)) {
      return [...candidates].sort((a, b) => b.degree - a.degree)[0];
    }
    let bestBefore = null;
    let bestClosest = null;
    let bestClosestDist = Number.POSITIVE_INFINITY;
    for (const n of candidates) {
      if (n.line === void 0)
        continue;
      if (n.line <= line && (!bestBefore || n.line > (bestBefore.line ?? 0))) {
        bestBefore = n;
      }
      const dist = Math.abs(n.line - line);
      if (dist < bestClosestDist) {
        bestClosestDist = dist;
        bestClosest = n;
      }
    }
    return bestBefore ?? bestClosest ?? candidates[0];
  }
};

// ../../packages/core/dist/runner.js
import fs3 from "node:fs";
import os from "node:os";
import path3 from "node:path";

// ../../packages/core/dist/exec.js
import { execFile } from "node:child_process";
import fs2 from "node:fs";
import path2 from "node:path";
function execFileText(file, args, options) {
  return new Promise((resolve) => {
    execFile(file, args, {
      cwd: options.cwd,
      env: options.env,
      timeout: options.timeoutMs,
      maxBuffer: options.maxBuffer ?? 4 * 1024 * 1024,
      windowsHide: true,
      encoding: "buffer"
    }, (error, stdout, stderr) => resolve({ stdout: decodeOutput(stdout), stderr: decodeOutput(stderr), error }));
  });
}
function decodeOutput(output) {
  if (!output)
    return "";
  if (typeof output === "string")
    return output;
  return output.includes(0) ? output.toString("utf16le").replace(/\0/g, "") : output.toString("utf8");
}
function findExecutable(name, dirs) {
  for (const dir of dirs) {
    if (!dir || !path2.isAbsolute(dir))
      continue;
    const full = path2.join(dir, name);
    if (fs2.existsSync(full))
      return full;
  }
  return null;
}
function pathDirs() {
  return (process.env.PATH ?? "").split(path2.delimiter).filter(Boolean);
}
function resolveWslExe() {
  if (process.platform !== "win32")
    return null;
  const systemRoot = process.env.SystemRoot || process.env.windir || "C:\\Windows";
  return findExecutable("wsl.exe", [path2.join(systemRoot, "System32"), ...pathDirs()]);
}

// ../../packages/core/dist/runner.js
var inFlightRepos = /* @__PURE__ */ new Set();
var SYNC_TIMEOUT_MS = 115e3;
var MAX_OUTPUT_CHARS = 3e3;
function extraBinDirs() {
  return [path3.join(os.homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"];
}
function augmentedPath(currentPath = process.env.PATH ?? "") {
  const parts = currentPath.split(path3.delimiter).filter(Boolean);
  for (const dir of extraBinDirs()) {
    if (!parts.includes(dir))
      parts.unshift(dir);
  }
  return parts.join(path3.delimiter);
}
function resolveGraphifyBin() {
  const override = process.env.GRAPHIFY_BIN?.trim();
  if (override) {
    if (path3.isAbsolute(override)) {
      return fs3.existsSync(override) ? override : null;
    }
    return override;
  }
  const exeName = process.platform === "win32" ? "graphify.exe" : "graphify";
  return findExecutable(exeName, [...pathDirs(), ...extraBinDirs()]);
}
function truncateTail(text) {
  const trimmed = text.trim();
  if (trimmed.length <= MAX_OUTPUT_CHARS)
    return trimmed;
  return trimmed.slice(trimmed.length - MAX_OUTPUT_CHARS);
}
function graphifyArgs(mode, graphFile) {
  const effective = mode === "update" && !fs3.existsSync(graphFile) ? "extract" : mode;
  return { mode: effective, args: effective === "extract" ? ["extract", ".", "--code-only"] : ["update", "."] };
}
async function runGraphifyProcess(key, mode, command, run) {
  if (inFlightRepos.has(key)) {
    return { ok: false, mode, durationMs: 0, command, error: "A graphify scan is already running for this workspace." };
  }
  const startedAt = Date.now();
  inFlightRepos.add(key);
  try {
    const result = await run();
    const durationMs = Date.now() - startedAt;
    const output = truncateTail([result.stdout, result.stderr].filter(Boolean).join("\n")) || void 0;
    if (result.error) {
      return { ok: false, mode, durationMs, command, output, error: result.error.message || `graphify ${mode} failed` };
    }
    return { ok: true, mode, durationMs, command, output };
  } finally {
    inFlightRepos.delete(key);
  }
}
async function runGraphifySync(repoDir, mode = "update", relativeGraphPath = "graphify-out/graph.json") {
  const resolvedRepo = path3.resolve(repoDir);
  const graphify = graphifyArgs(mode, resolveGraphFilePath(resolvedRepo, relativeGraphPath));
  const command = `graphify ${graphify.args.join(" ")}`;
  const bin = resolveGraphifyBin();
  if (!bin) {
    return {
      ok: false,
      mode: graphify.mode,
      durationMs: 0,
      command,
      error: 'graphify CLI not found. Install with: uv tool install "graphifyy[leiden,watch]"'
    };
  }
  return runGraphifyProcess(resolvedRepo, graphify.mode, command, () => execFileText(bin, graphify.args, {
    cwd: resolvedRepo,
    timeoutMs: SYNC_TIMEOUT_MS,
    env: { ...process.env, PATH: augmentedPath(process.env.PATH) }
  }));
}
async function runGraphifyInWsl(distro, linuxPath, fsGraphFile, mode = "update") {
  const graphify = graphifyArgs(mode, fsGraphFile);
  const command = `graphify ${graphify.args.join(" ")}`;
  const wslExe = resolveWslExe();
  if (!wslExe || !/^[A-Za-z0-9._-]+$/.test(distro) || !linuxPath.startsWith("/") || linuxPath.split("/").includes("..")) {
    return { ok: false, mode: graphify.mode, durationMs: 0, command, error: "Cannot run graphify in this WSL workspace." };
  }
  const args = graphify.args.join(" ");
  const script = `if command -v graphify >/dev/null 2>&1; then exec graphify ${args}; else exec "$HOME/.local/bin/graphify" ${args}; fi`;
  return runGraphifyProcess(`wsl:${distro}:${linuxPath}`, graphify.mode, command, () => execFileText(wslExe, ["-d", distro, "--cd", linuxPath, "--", "bash", "-lc", script], { timeoutMs: SYNC_TIMEOUT_MS }));
}

// ../../packages/core/dist/context-packet.js
var TEMPLATE_PROMPTS = {
  explain: "Explain how this code works, its responsibilities, and key dependencies based on the graph context below.",
  refactor: "Propose a clean refactor that reduces coupling without breaking the callers and tests listed below.",
  "break-cycle": "Break this circular dependency cleanly (e.g. extract shared types/interface or invert dependency) without changing runtime behavior.",
  tests: "Write focused unit tests covering the target behavior, edge cases, and callers shown below.",
  trace: "Trace the data and control flow across these symbols and identify any missing validation or brittle coupling."
};
function fmtLocation(file, loc) {
  if (!file)
    return "external";
  return loc ? `${file}:${loc}` : file;
}
function fmtNodeLine(label, file, loc, extra) {
  const base = `- \`${label}\` (\`${fmtLocation(file, loc)}\`)`;
  return extra ? `${base} \u2014 ${extra}` : base;
}
function collectFiles(items) {
  const files = /* @__PURE__ */ new Set();
  for (const item of items) {
    if (item.sourceFile)
      files.add(item.sourceFile);
  }
  return files;
}
function flattenLinks(groups) {
  const out = [];
  for (const [rel, refs] of Object.entries(groups)) {
    for (const ref of refs) {
      out.push({ rel, ref });
    }
  }
  return out;
}
function withTemplatePrefix(template, body) {
  if (!template || template === "none")
    return body;
  const prompt = TEMPLATE_PROMPTS[template];
  return prompt ? `${prompt}

${body}` : body;
}
function buildFilterLine(index, req) {
  const parts = [index.workspaceName];
  if (req.language)
    parts.push(`lang=${req.language}`);
  if (req.folder)
    parts.push(`folder=${req.folder}/`);
  return parts.join(" \xB7 ");
}
function buildContextPacket(index, req) {
  const scope = buildFilterLine(index, req);
  let title = "Graphify Context";
  const lines = [];
  let nodeCount = 0;
  const fileSet = /* @__PURE__ */ new Set();
  if (req.kind === "node") {
    const targetId = req.nodeId ?? index.getSummary({ language: req.language, folder: req.folder }).defaultFocusNodeId;
    const detail = targetId ? index.getNodeDetail(targetId) : null;
    if (!detail) {
      return {
        title: "Node Not Found",
        markdown: `## Graphify Context
- Scope: \`${scope}\`
- No matching symbol found.`,
        tokenEstimate: 16,
        nodeCount: 0,
        fileCount: 0
      };
    }
    title = `Symbol: ${detail.label}`;
    nodeCount = 1;
    if (detail.sourceFile)
      fileSet.add(detail.sourceFile);
    const inc = flattenLinks(detail.incoming);
    const out = flattenLinks(detail.outgoing);
    for (const item of [...inc, ...out]) {
      nodeCount += 1;
      if (item.ref.sourceFile)
        fileSet.add(item.ref.sourceFile);
    }
    lines.push(`## Graphify Context: \`${detail.label}\``);
    lines.push(`- **Target:** \`${fmtLocation(detail.sourceFile, detail.sourceLocation)}\` (${detail.communityLabel}, deg ${detail.degree})`);
    lines.push(`- **Scope:** ${scope}`);
    if (inc.length > 0) {
      lines.push(`- **Incoming (${inc.length}, showing up to 15):**`);
      for (const item of inc.slice(0, 15)) {
        lines.push(`  ${fmtNodeLine(item.ref.label, item.ref.sourceFile, item.ref.sourceLocation, `${item.rel} (${item.ref.confidence})`)}`);
      }
    }
    if (out.length > 0) {
      lines.push(`- **Outgoing (${out.length}, showing up to 15):**`);
      for (const item of out.slice(0, 15)) {
        lines.push(`  ${fmtNodeLine(item.ref.label, item.ref.sourceFile, item.ref.sourceLocation, `${item.rel} (${item.ref.confidence})`)}`);
      }
    }
  } else if (req.kind === "subgraph") {
    const subMode = req.subgraphMode ?? "ego";
    const sub = index.getSubgraph({
      workspaceId: req.workspaceId,
      mode: subMode,
      nodeId: req.nodeId,
      targetNodeId: req.targetNodeId,
      communityId: req.communityId,
      depth: req.depth ?? 2,
      language: req.language,
      folder: req.folder,
      maxNodes: 80
    });
    const focus = sub.nodes.find((n) => n.id === sub.focusId) ?? sub.nodes[0];
    title = `${subMode.toUpperCase()}: ${focus?.label ?? "Subgraph"}`;
    nodeCount = sub.nodes.length;
    for (const f of collectFiles(sub.nodes))
      fileSet.add(f);
    lines.push(`## Graphify Context: ${subMode.toUpperCase()} for \`${focus?.label ?? "Subgraph"}\``);
    if (focus) {
      lines.push(`- **Target:** \`${fmtLocation(focus.sourceFile, focus.sourceLocation)}\` (C${focus.community}, deg ${focus.degree})`);
    }
    lines.push(`- **Scope:** ${scope} \xB7 depth ${req.depth ?? 2} \xB7 ${sub.nodes.length} nodes \xB7 ${sub.edges.length} edges`);
    const byHop = /* @__PURE__ */ new Map();
    const tests = [];
    for (const n of sub.nodes) {
      if (n.id === focus?.id)
        continue;
      if (n.role === "test")
        tests.push(n);
      const list = byHop.get(n.hop) ?? [];
      list.push(n);
      byHop.set(n.hop, list);
    }
    for (const hop of Array.from(byHop.keys()).sort((a, b) => a - b)) {
      const group = byHop.get(hop) ?? [];
      lines.push(`- **Hop ${hop} (${group.length}, showing up to 14):**`);
      for (const n of group.slice(0, 14)) {
        lines.push(`  ${fmtNodeLine(n.label, n.sourceFile, n.sourceLocation, n.role)}`);
      }
    }
    if (tests.length > 0) {
      lines.push(`- **Tests exercising target (${tests.length}):**`);
      for (const t of tests.slice(0, 10)) {
        lines.push(`  ${fmtNodeLine(t.label, t.sourceFile, t.sourceLocation)}`);
      }
    }
  } else if (req.kind === "community") {
    const summary = index.getSummary({ language: req.language, folder: req.folder });
    const comm = summary.communities.find((c) => c.id === req.communityId) ?? summary.communities[0];
    const sub = index.getSubgraph({
      mode: "community",
      communityId: comm?.id,
      language: req.language,
      folder: req.folder,
      maxNodes: 60
    });
    title = comm ? `Community: ${comm.label}` : "Community";
    nodeCount = sub.nodes.length;
    for (const f of collectFiles(sub.nodes))
      fileSet.add(f);
    lines.push(`## Graphify Context: ${title}`);
    if (comm) {
      lines.push(`- **Metrics:** ${comm.nodeCount} nodes \xB7 ${comm.fileCount} files \xB7 cohesion ${Math.round(comm.cohesion * 100)}%`);
    }
    lines.push(`- **Scope:** ${scope}`);
    const members = sub.nodes.filter((n) => n.role === "member");
    const bridges = sub.nodes.filter((n) => n.role === "bridge");
    lines.push(`- **Top Symbols (${members.length} sampled):**`);
    for (const m of members.slice(0, 14)) {
      lines.push(`  ${fmtNodeLine(m.label, m.sourceFile, m.sourceLocation, `deg ${m.degree}`)}`);
    }
    if (bridges.length > 0) {
      lines.push(`- **Cross-Community Bridges (${bridges.length}):**`);
      for (const b of bridges.slice(0, 10)) {
        lines.push(`  ${fmtNodeLine(b.label, b.sourceFile, b.sourceLocation, `C${b.community}`)}`);
      }
    }
  } else if (req.kind === "cycle") {
    const files = req.cycleFiles ?? [];
    title = `Import Cycle (${Math.max(0, files.length - 1)} hops)`;
    for (const f of files)
      fileSet.add(f);
    lines.push(`## Graphify Context: Circular Import (${files.join(" -> ")})`);
    lines.push(`- **Scope:** ${scope}`);
    for (const file of Array.from(new Set(files))) {
      const hits = index.search({ query: file, limit: 4 }).hits.filter((h) => h.sourceFile === file);
      nodeCount += hits.length;
      lines.push(`- **\`${file}\`**: ${hits.length > 0 ? hits.map((h) => `\`${h.label}\``).join(", ") : "module file"}`);
    }
  } else if (req.kind === "surprise") {
    const s = req.surprise;
    title = s ? `Surprise: ${s.source} -> ${s.target}` : "Inferred Surprise";
    lines.push(`## Graphify Context: Inferred Bridge`);
    lines.push(`- **Scope:** ${scope}`);
    if (s) {
      nodeCount = 2;
      for (const f of s.sourceFiles)
        fileSet.add(f);
      lines.push(`- **Edge:** \`${s.source}\` --[${s.relation}]--> \`${s.target}\` (${s.confidence})`);
      if (s.sourceFiles.length > 0) {
        lines.push(`- **Files:** ${s.sourceFiles.map((f) => `\`${f}\``).join(", ")}`);
      }
      lines.push(`- **Why flagged:** ${s.why}`);
    }
  } else if (req.kind === "pinned") {
    const ids = Array.from(new Set(req.nodeIds ?? []));
    title = `Pinned Basket (${ids.length} symbols)`;
    lines.push(`## Graphify Context: Pinned Symbols (${ids.length})`);
    lines.push(`- **Scope:** ${scope}`);
    const details = ids.map((id) => index.getNodeDetail(id)).filter((d) => d !== null);
    nodeCount = details.length;
    for (const d of details) {
      if (d.sourceFile)
        fileSet.add(d.sourceFile);
      lines.push(fmtNodeLine(d.label, d.sourceFile, d.sourceLocation, `${d.communityLabel}, deg ${d.degree}`));
    }
    if (details.length >= 2) {
      lines.push(`- **Connecting Paths:**`);
      for (let i = 0; i < Math.min(details.length - 1, 4); i += 1) {
        const a = details[i];
        const b = details[i + 1];
        const pathSub = index.getSubgraph({
          mode: "path",
          nodeId: a.id,
          targetNodeId: b.id,
          maxNodes: 20
        });
        for (const f of collectFiles(pathSub.nodes))
          fileSet.add(f);
        const chain2 = pathSub.nodes.map((n) => `\`${n.label}\``).join(" -> ");
        lines.push(`  - \`${a.label}\` \u2194 \`${b.label}\`: ${chain2 || "no direct path within graph"}`);
      }
    }
  }
  const markdown = withTemplatePrefix(req.promptTemplate, lines.join("\n"));
  return {
    title,
    markdown,
    tokenEstimate: Math.max(1, Math.ceil(markdown.length / 4)),
    nodeCount,
    fileCount: fileSet.size
  };
}

// ../../packages/core/dist/nav-bridge.js
import fs4 from "node:fs";
import os2 from "node:os";
import path4 from "node:path";
var NAV_BRIDGE_FILE = path4.join(os2.tmpdir(), "graphify-studio-nav.json");
var ALLOWED_LENSES = /* @__PURE__ */ new Set(["map", "dag", "radar"]);
var ALLOWED_DAG_MODES = /* @__PURE__ */ new Set(["community", "ego", "blast", "path"]);
function sanitizeNavPayload(raw) {
  if (!raw || typeof raw !== "object")
    return null;
  const obj = raw;
  const clean = {};
  if (typeof obj.workspaceId === "string" && obj.workspaceId.length > 0) {
    clean.workspaceId = obj.workspaceId;
  }
  if (typeof obj.lens === "string" && ALLOWED_LENSES.has(obj.lens)) {
    clean.lens = obj.lens;
  }
  if (typeof obj.dagMode === "string" && ALLOWED_DAG_MODES.has(obj.dagMode)) {
    clean.dagMode = obj.dagMode;
  }
  if (typeof obj.nodeId === "string" && obj.nodeId.length > 0)
    clean.nodeId = obj.nodeId;
  if (typeof obj.targetNodeId === "string" && obj.targetNodeId.length > 0) {
    clean.targetNodeId = obj.targetNodeId;
  }
  if (typeof obj.communityId === "string" && obj.communityId.length > 0) {
    clean.communityId = obj.communityId;
  }
  if (obj.language === null || typeof obj.language === "string" && obj.language.length > 0) {
    clean.language = obj.language;
  }
  if (obj.folder === null || typeof obj.folder === "string" && obj.folder.length > 0) {
    clean.folder = obj.folder;
  }
  if (Array.isArray(obj.highlightIds)) {
    clean.highlightIds = obj.highlightIds.filter((id) => typeof id === "string" && id.length > 0).slice(0, 50);
  }
  if (typeof obj.note === "string" && obj.note.length > 0) {
    clean.note = obj.note.slice(0, 240);
  }
  return clean;
}
function readNavSignal(filePath = NAV_BRIDGE_FILE) {
  if (!fs4.existsSync(filePath))
    return null;
  try {
    const raw = JSON.parse(fs4.readFileSync(filePath, "utf8"));
    if (typeof raw?.ts !== "number" || !Number.isFinite(raw.ts))
      return null;
    const payload = sanitizeNavPayload(raw.payload);
    if (!payload)
      return null;
    return { ts: raw.ts, payload };
  } catch {
    return null;
  }
}

// ../../packages/core/dist/remote-workspace.js
import fs5 from "node:fs";
import path5 from "node:path";
function resolveWorkspaceFsPath(workspacePath, hostId, platform = process.platform) {
  if (hostId == null || hostId.length === 0 || hostId === "local") {
    return workspacePath;
  }
  const decoded = decodeHostId(hostId);
  if (hostId.startsWith("ssh:") || decoded.startsWith("ssh:")) {
    return null;
  }
  const distro = wslDistro(decoded);
  if (!distro) {
    return pathIsReachable(workspacePath) ? workspacePath : null;
  }
  if (isWslUnc(workspacePath)) {
    return workspacePath;
  }
  if (platform === "win32" && isPosixAbsolute(workspacePath)) {
    return toWslUnc(distro, workspacePath);
  }
  if (pathIsReachable(workspacePath)) {
    return workspacePath;
  }
  return null;
}
function decodeHostId(hostId) {
  try {
    return decodeURIComponent(hostId);
  } catch {
    return hostId;
  }
}
function wslDistro(decodedHostId) {
  const match = /^runtime:wsl:(.+)$/i.exec(decodedHostId);
  const distro = match?.[1]?.trim() ?? "";
  return distro.length > 0 ? distro : null;
}
function isWslUnc(workspacePath) {
  return /^\\\\wsl\.localhost\\/i.test(workspacePath) || /^\\\\wsl\$\\/i.test(workspacePath);
}
function isPosixAbsolute(workspacePath) {
  return workspacePath.startsWith("/") && !workspacePath.startsWith("//");
}
function toWslUnc(distro, workspacePath) {
  const rest = workspacePath.split(/[/\\]+/).filter((segment) => segment.length > 0).join("\\");
  return `\\\\wsl.localhost\\${distro}\\${rest}`;
}
function pathIsReachable(workspacePath) {
  try {
    return fs5.existsSync(workspacePath);
  } catch {
    return false;
  }
}
var WSL_LOCALHOST_ROOT = "\\\\wsl.localhost\\";
var WSL_LEGACY_ROOT = "\\\\wsl$\\";
var DEFAULT_LISTING_TIMEOUT_MS = 2e3;
var WSL_EXE_LIST_TIMEOUT_MS = 15e3;
var DEFAULT_LISTING_TTL_MS = 3e4;
function parseWorkspaceIdPath(workspaceId) {
  const separator = workspaceId.indexOf("::");
  if (separator <= 0)
    return null;
  const workspacePath = workspaceId.slice(separator + 2);
  if (!isSafePosixAbsolute(workspacePath))
    return null;
  return workspacePath;
}
function resolveWorkspaceIdFsPath(workspaceId, hostId, relativeGraphPath, probe) {
  const timeoutMs = probe?.timeoutMs ?? DEFAULT_LISTING_TIMEOUT_MS;
  return withTimeout(resolveWorkspaceIdFsPathInner(workspaceId, hostId, relativeGraphPath, probe), timeoutMs, null);
}
async function resolveWorkspaceIdFsPathInner(workspaceId, hostId, relativeGraphPath, probe) {
  const workspacePath = parseWorkspaceIdPath(workspaceId);
  if (!workspacePath)
    return null;
  const platform = probe?.platform ?? process.platform;
  if (platform !== "win32")
    return null;
  if (!isSafeRelativeGraphPath(relativeGraphPath))
    return null;
  const host = classifyWorkspaceHost(hostId);
  if (host.kind === "reject")
    return null;
  const exists = probe?.exists ?? defaultExists;
  const distroRoot = probe?.distroRoot;
  if (host.kind === "wsl") {
    return acceptDistro(host.distro, WSL_LOCALHOST_ROOT, workspacePath, relativeGraphPath, distroRoot, exists);
  }
  const listed = await readDistroEntries(probe?.listDistros ?? sharedWslDistroLister());
  const checks = await Promise.all(listed.map((entry) => acceptDistro(entry.distro, entry.root, workspacePath, relativeGraphPath, distroRoot, exists)));
  const found = checks.filter((candidate) => candidate !== null);
  const withGraph = found.filter((candidate) => candidate.hasGraph);
  const candidates = withGraph.length > 0 ? withGraph : found;
  return candidates.length === 1 ? candidates[0] : null;
}
function createWslDistroLister(options) {
  const readdir = options?.readdir ?? defaultReaddir;
  const listFallback = options?.listFallback ?? listDistrosWithWslExe;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_LISTING_TIMEOUT_MS;
  const ttlMs = options?.ttlMs ?? DEFAULT_LISTING_TTL_MS;
  let cached = null;
  let inflight = null;
  return function listWslDistros() {
    if (cached && Date.now() - cached.at < ttlMs)
      return Promise.resolve(cached.value);
    inflight ??= readShares(readdir, listFallback).catch(() => []).then((value) => {
      cached = { at: Date.now(), value };
      return value;
    }).finally(() => {
      inflight = null;
    });
    return withTimeout(inflight, timeoutMs, []);
  };
}
function sharedWslDistroLister() {
  sharedLister ??= createWslDistroLister();
  return sharedLister;
}
var sharedLister = null;
function isSafePosixAbsolute(workspacePath) {
  if (!workspacePath.startsWith("/") || workspacePath.startsWith("//"))
    return false;
  if (workspacePath.includes("\\"))
    return false;
  if (/^[A-Za-z]:/.test(workspacePath))
    return false;
  const segments = workspacePath.split("/");
  let sawName = false;
  for (const segment of segments) {
    if (segment === "." || segment === "..")
      return false;
    if (segment.length > 0)
      sawName = true;
  }
  return sawName;
}
function isSafeRelativeGraphPath(relativeGraphPath) {
  if (!relativeGraphPath || path5.isAbsolute(relativeGraphPath))
    return false;
  if (relativeGraphPath.startsWith("\\") || /^[A-Za-z]:/.test(relativeGraphPath))
    return false;
  const segments = relativeGraphPath.split(/[/\\]+/).filter((segment) => segment.length > 0);
  if (segments.length === 0)
    return false;
  return segments.every((segment) => segment !== "." && segment !== "..");
}
function isSafeDistroName(distro) {
  if (!distro || distro === "." || distro === "..")
    return false;
  return !/[/\\]/.test(distro);
}
function classifyWorkspaceHost(hostId) {
  if (hostId == null || hostId.length === 0)
    return { kind: "probe" };
  const decoded = decodeHostId(hostId);
  if (hostId.startsWith("ssh:") || decoded.startsWith("ssh:") || hostId === "local" || decoded === "local") {
    return { kind: "reject" };
  }
  const distro = wslDistro(decoded);
  if (!distro || !isSafeDistroName(distro))
    return { kind: "reject" };
  return { kind: "wsl", distro };
}
async function acceptDistro(distro, shareRoot, workspacePath, relativeGraphPath, distroRoot, exists) {
  if (!isSafeDistroName(distro))
    return null;
  const fsPath = workspaceDirectory(distro, shareRoot, workspacePath, distroRoot);
  const graphPath = graphFilePath(fsPath, relativeGraphPath, distroRoot != null);
  const hasGraph = await callExists(exists, graphPath);
  if (!hasGraph && !await callExists(exists, fsPath))
    return null;
  return { workspacePath, fsPath, distro, hasGraph };
}
function workspaceDirectory(distro, shareRoot, workspacePath, distroRoot) {
  const segments = workspacePath.split("/").filter((segment) => segment.length > 0);
  const base = distroRoot ? distroRoot(distro, shareRoot) : `${shareRoot}${distro}`;
  if (distroRoot)
    return path5.join(base, ...segments);
  return `${base}\\${segments.join("\\")}`;
}
function graphFilePath(fsPath, relativeGraphPath, customRoot) {
  const segments = relativeGraphPath.split(/[/\\]+/).filter((segment) => segment.length > 0);
  if (customRoot)
    return path5.join(fsPath, ...segments);
  return `${fsPath}\\${segments.join("\\")}`;
}
async function callExists(exists, fsPath) {
  try {
    return await exists(fsPath);
  } catch {
    return false;
  }
}
async function defaultExists(fsPath) {
  try {
    await fs5.promises.access(fsPath);
    return true;
  } catch {
    return false;
  }
}
async function readDistroEntries(listDistros) {
  try {
    const listed = await listDistros();
    if (!Array.isArray(listed))
      return [];
    const entries = [];
    for (const item of listed) {
      const entry = normalizeDistroEntry(item);
      if (entry)
        entries.push(entry);
    }
    return entries;
  } catch {
    return [];
  }
}
function normalizeDistroEntry(item) {
  if (typeof item === "string") {
    return isSafeDistroName(item) ? { distro: item, root: WSL_LOCALHOST_ROOT } : null;
  }
  if (!item || typeof item.distro !== "string" || typeof item.root !== "string")
    return null;
  if (!isSafeDistroName(item.distro))
    return null;
  return { distro: item.distro, root: item.root };
}
async function defaultReaddir(root) {
  const entries = await fs5.promises.readdir(root, { withFileTypes: true });
  return entries;
}
async function readShares(readdir, listFallback) {
  const primary = await readShare(readdir, WSL_LOCALHOST_ROOT);
  if (primary !== null)
    return primary;
  const legacy = await readShare(readdir, WSL_LEGACY_ROOT);
  if (legacy !== null)
    return legacy;
  return listFallback();
}
async function listDistrosWithWslExe() {
  const wslExe = resolveWslExe();
  if (!wslExe)
    return [];
  const result = await execFileText(wslExe, ["--list", "--quiet"], { timeoutMs: WSL_EXE_LIST_TIMEOUT_MS });
  if (result.error)
    return [];
  return result.stdout.split(/\r?\n/).map((name) => name.trim()).filter(isSafeDistroName).map((distro) => ({ distro, root: WSL_LOCALHOST_ROOT }));
}
async function readShare(readdir, root) {
  try {
    const entries = await readdir(root);
    if (!Array.isArray(entries))
      return null;
    const listed = [];
    for (const entry of entries) {
      if (!entry || typeof entry.name !== "string")
        continue;
      if (typeof entry.isFile === "function" && entry.isFile())
        continue;
      if (!isSafeDistroName(entry.name))
        continue;
      listed.push({ distro: entry.name, root });
    }
    return listed;
  } catch {
    return null;
  }
}
function withTimeout(work, ms, fallback) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled)
        return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(fallback), ms);
    work.then((value) => finish(value), () => finish(fallback));
  });
}

// ../../packages/core/dist/orca-cli.js
import os3 from "node:os";
import path6 from "node:path";
var ORCA_CLI_TIMEOUT_MS = 2e4;
var ENVIRONMENT_TTL_MS = 3e4;
var WSL_HOST_PREFIX = "runtime:wsl%3A";
var ORCA_CLI_TARGET = "orca-cli:";
function resolveOrcaCli() {
  if (process.platform !== "win32")
    return null;
  const localAppData = process.env.LOCALAPPDATA || path6.join(os3.homedir(), "AppData", "Local");
  return findExecutable("orca.exe", [...pathDirs(), path6.join(localAppData, "Programs", "orca", "resources", "bin")]);
}
async function orcaCliJson(args, timeoutMs = ORCA_CLI_TIMEOUT_MS) {
  const cli = resolveOrcaCli();
  if (!cli)
    throw new Error("Orca CLI (orca.exe) not found");
  const res = await execFileText(cli, [...args, "--json"], { timeoutMs });
  let parsed = null;
  try {
    parsed = JSON.parse(res.stdout);
  } catch {
    parsed = null;
  }
  if (parsed?.ok)
    return parsed.result;
  throw new Error(parsed?.error?.message || res.stderr.trim() || res.error?.message || `orca ${args[0]} failed`);
}
var environments = /* @__PURE__ */ new Map();
async function orcaWslEnvironment(distro) {
  const id = `wsl:${distro.toLowerCase()}`;
  const cached = environments.get(id);
  if (cached && Date.now() - cached.at < ENVIRONMENT_TTL_MS)
    return cached.name;
  const result = await orcaCliJson([
    "host",
    "list",
    "--include-wsl"
  ]);
  const name = result.hosts?.find((host) => host.kind === "environment" && host.id?.toLowerCase() === id)?.name ?? null;
  if (name)
    environments.set(id, { at: Date.now(), name });
  else
    environments.delete(id);
  return name;
}
function wslDistroOf(workspace, platform = process.platform) {
  if (!workspace?.idDerived || platform !== "win32")
    return null;
  if (!workspace.hostId?.startsWith(WSL_HOST_PREFIX))
    return null;
  try {
    return decodeURIComponent(workspace.hostId.slice(WSL_HOST_PREFIX.length)) || null;
  } catch {
    return null;
  }
}
function cliChatTargets(agents, terminals) {
  const writable = terminals.filter((terminal) => terminal.handle && terminal.writable !== false);
  const handleByPane = /* @__PURE__ */ new Map();
  for (const terminal of writable) {
    if (terminal.handle && terminal.tabId && terminal.leafId) {
      handleByPane.set(`${terminal.tabId}:${terminal.leafId}`, terminal.handle);
    }
  }
  const targets = [];
  const agentHandles = /* @__PURE__ */ new Set();
  for (const agent of [...agents].sort((a, b) => Number(a.state === "done") - Number(b.state === "done"))) {
    const handle = agent.kind !== "chat" && agent.paneKey ? handleByPane.get(agent.paneKey) : void 0;
    let ref;
    if (handle) {
      if (agentHandles.has(handle))
        continue;
      agentHandles.add(handle);
      ref = `terminal:${handle}`;
    } else if (agent.kind !== "terminal" && agent.orcaSessionId) {
      ref = `agent:${agent.orcaSessionId}`;
    } else {
      continue;
    }
    targets.push({
      id: `${ORCA_CLI_TARGET}${ref}`,
      label: `${agent.agent || "agent"} (${agent.title || agent.state || "open"})`,
      kind: "agent",
      agent: agent.agent ?? null,
      state: agent.state
    });
  }
  for (const { handle, title } of writable) {
    if (!handle || agentHandles.has(handle))
      continue;
    targets.push({ id: `${ORCA_CLI_TARGET}terminal:${handle}`, label: title || handle, kind: "terminal" });
  }
  return targets;
}
async function sendCliChat(scope, target, text, enter) {
  const ref = target.id.slice(ORCA_CLI_TARGET.length);
  const fail = (error) => ({ ok: false, delivery: "terminal", targetLabel: target.label, error });
  try {
    if (ref.startsWith("agent:")) {
      if (!enter)
        return fail("This agent runs in WSL and only takes sent messages. Use Send Now or Copy Context.");
      await orcaCliJson(["agent", "send", `--id=${ref.slice("agent:".length)}`, `--text=${text}`, ...scope.environment]);
    } else {
      const args = ["terminal", "send", "--terminal", ref.slice("terminal:".length), `--text=${text}`];
      await orcaCliJson([...args, ...enter ? ["--enter"] : [], ...scope.environment]);
    }
    return { ok: true, delivery: "terminal", targetLabel: target.label };
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
}

// src/worker.ts
var DEFAULT_GRAPH_PATH = "graphify-out/graph.json";
var NO_WORKSPACE_ERROR = "No workspace is open";
var NO_WORKSPACE_SCAN_ERROR = "No workspace is open to scan.";
var UNLISTED_RUNTIME_ERROR = "The focused workspace is open in a remote runtime (WSL or SSH) that this worker cannot reach.";
var NO_WORKSPACE_ID = "none";
var WATCH_DEBOUNCE_MS = 300;
var LAUNCHABLE_AGENTS = /* @__PURE__ */ new Set([
  "claude",
  "cursor",
  "antigravity",
  "codex",
  "copilot",
  "opencode",
  "pi"
]);
var wslProbeForTests = null;
var wslListerForTests = null;
function __setWslProbeForTests(probe) {
  wslProbeForTests = probe;
  wslListerForTests = probe?.readdir ? createWslDistroLister({ readdir: probe.readdir, timeoutMs: probe.timeoutMs }) : null;
}
var cache = /* @__PURE__ */ new Map();
var watchers = [];
var watchedDirs = /* @__PURE__ */ new Set();
var debounceTimers = /* @__PURE__ */ new Map();
var generation = 0;
var activeOrca = null;
var lastFocusedWorkspaceId = null;
var lastFocusUnlisted = false;
var lastNavTs = 0;
function toJsonSafe(value) {
  if (value === null || value === void 0) return value;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => toJsonSafe(item));
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (v !== void 0) {
      out[k] = toJsonSafe(v);
    }
  }
  return out;
}
async function activate(orca) {
  cleanup();
  activeOrca = orca;
  const token = generation;
  orca.panels.handle("workspaces.list", async () => toJsonSafe(await listWorkspaceInfos(orca)));
  orca.panels.handle("graph.summary", async (input) => toJsonSafe(await summarize(orca, input ?? {})));
  orca.panels.handle("graph.macroPage", async (input) => {
    const index = await resolveIndex(orca, input?.workspaceId);
    return toJsonSafe(index.getMacroPage(input ?? {}));
  });
  orca.panels.handle("graph.subgraph", async (input) => {
    const request = input ?? { mode: "ego" };
    const index = await resolveIndex(orca, request.workspaceId);
    return toJsonSafe(index.getSubgraph(request));
  });
  orca.panels.handle("graph.nodeDetail", async (input) => {
    const id = input && typeof input.id === "string" ? input.id : "";
    const index = await resolveIndex(orca, input?.workspaceId);
    return toJsonSafe(index.getNodeDetail(id));
  });
  orca.panels.handle("graph.search", async (input) => {
    const request = input ?? { query: "" };
    const index = await resolveIndex(orca, request.workspaceId);
    return toJsonSafe(index.search(request));
  });
  orca.panels.handle("graph.reload", async (input) => toJsonSafe(await reloadWorkspace(orca, input?.workspaceId)));
  orca.panels.handle("graph.sync", async (input) => toJsonSafe(await syncGraph(orca, input ?? {})));
  orca.panels.handle("editor.open", async (input) => toJsonSafe(await openEditor(orca, input)));
  orca.panels.handle("context.build", async (input) => {
    const request = input ?? { kind: "node" };
    const index = await resolveIndex(orca, request.workspaceId);
    return toJsonSafe(buildContextPacket(index, request));
  });
  orca.panels.handle("chat.targets", async (input) => toJsonSafe(await listChatTargets(orca, input?.workspaceId)));
  orca.panels.handle("chat.send", async (input) => toJsonSafe(await sendChat(orca, input)));
  orca.panels.handle("agent.launch", async (input) => toJsonSafe(await launchAgent(orca, input)));
  orca.panels.handle("graph.navigate", async (input) => toJsonSafe(postNavigate(orca, input)));
  orca.commands.register("graphify.open", async () => {
    orca.log("graphify.open");
    const summary = await reloadFocused(orca);
    return { opened: true, workspaceId: summary?.workspaceId ?? null };
  });
  orca.commands.register("graphify.refresh", async () => {
    orca.log("graphify.refresh");
    return reloadFocused(orca);
  });
  orca.commands.register("graphify.focus", async (args) => {
    const record = args && typeof args === "object" ? args : {};
    const lens = record.lens === "map" || record.lens === "dag" ? record.lens : void 0;
    const node = typeof record.node === "string" && record.node.length > 0 ? record.node : void 0;
    return postNavigate(orca, {
      workspaceId: lastFocusedWorkspaceId ?? void 0,
      lens,
      nodeId: node
    });
  });
  orca.events.on("workspace.changed", async (payload) => {
    if (generation !== token) return;
    await syncFocusedWorkspace(orca, token, payload?.context ?? null);
  });
  startNavWatch(orca);
  await syncFocusedWorkspace(orca, token, void 0, true);
}
function deactivate() {
  cleanup();
}
function cleanup() {
  generation += 1;
  activeOrca = null;
  lastFocusedWorkspaceId = null;
  lastFocusUnlisted = false;
  for (const timer of debounceTimers.values()) clearTimeout(timer);
  debounceTimers.clear();
  for (const watcher of watchers) {
    try {
      watcher.close();
    } catch {
    }
  }
  watchers.length = 0;
  watchedDirs.clear();
  cache.clear();
}
async function readGraphPath(orca) {
  try {
    const value = await orca.settings.get("graphPath");
    if (typeof value === "string" && value.trim().length > 0) return value.trim();
  } catch {
  }
  try {
    const result = await orca.host.call("settings.get", {});
    const value = result.settings.graphPath;
    if (typeof value === "string" && value.trim().length > 0) return value.trim();
  } catch {
  }
  return DEFAULT_GRAPH_PATH;
}
function formatWorkspaceLabel(projectName, workspaceName) {
  if (projectName && workspaceName && projectName !== workspaceName) {
    return `${projectName} (${workspaceName})`;
  }
  return projectName || workspaceName;
}
function isFocusedWorkspace(workspace, context) {
  if (!context) return false;
  if (context.workspaceId) return workspaceMatchesId(workspace, context.workspaceId);
  return workspace.name === context.displayName && (workspace.branch ?? "") === context.branch;
}
async function readProjectList(orca) {
  try {
    const listed = await orca.host.call("project.list", {});
    return {
      failed: false,
      projects: listed.projects ?? []
    };
  } catch {
    return { failed: true, projects: [] };
  }
}
async function listedWorkspaces(orca, contextOverride) {
  const [listed, projectListed, context, relativeGraphPath] = await Promise.all([
    orca.host.call("workspace.list", {}),
    readProjectList(orca),
    contextOverride !== void 0 ? Promise.resolve(contextOverride) : orca.host.call("workspace.readContext", {}),
    readGraphPath(orca)
  ]);
  const projectById = /* @__PURE__ */ new Map();
  const projectHostByRepoId = /* @__PURE__ */ new Map();
  for (const project of projectListed.projects) {
    if (project.id) {
      const hostId = project.hostId ?? null;
      projectById.set(project.id, { name: project.name, path: project.path, hostId });
      projectHostByRepoId.set(project.id, hostId);
    }
  }
  const rows = listed.workspaces ?? [];
  const mapped = rows.filter((workspace) => typeof workspace.path === "string" && workspace.path.length > 0).map((workspace) => {
    const projectMeta = workspace.projectId ? projectById.get(workspace.projectId) : void 0;
    const projectName = workspace.project || projectMeta?.name || null;
    const name = workspace.name || workspace.id;
    return {
      id: workspace.id,
      name,
      displayLabel: formatWorkspaceLabel(projectName, name),
      project: projectName,
      projectId: workspace.projectId ?? null,
      projectPath: projectMeta?.path ?? null,
      projectHostId: projectMeta?.hostId ?? null,
      path: workspace.path,
      hostId: workspace.hostId ?? null,
      branch: workspace.branch ?? null
    };
  });
  const focused = mapped.find((workspace) => isFocusedWorkspace(workspace, context)) ?? (context?.workspaceId ? null : mapped[0] ?? null);
  if (!focused && !projectListed.failed && context?.workspaceId) {
    const derived = await deriveWorkspaceFromId(context, projectById, relativeGraphPath);
    if (derived) {
      return { workspaces: [derived, ...mapped], focused: derived, context, projectHostByRepoId };
    }
  }
  if (focused) {
    mapped.sort((a, b) => Number(b.id === focused.id) - Number(a.id === focused.id));
  }
  return { workspaces: mapped, focused, context: context ?? null, projectHostByRepoId };
}
function workerPlatform() {
  return wslProbeForTests?.platform ?? process.platform;
}
function wslProbeOptions() {
  if (!wslProbeForTests) return {};
  const probe = {};
  if (wslProbeForTests.platform) probe.platform = wslProbeForTests.platform;
  if (wslProbeForTests.distroRoot) probe.distroRoot = wslProbeForTests.distroRoot;
  if (wslProbeForTests.timeoutMs != null) probe.timeoutMs = wslProbeForTests.timeoutMs;
  if (wslProbeForTests.listDistros) {
    probe.listDistros = wslProbeForTests.listDistros;
  } else if (wslListerForTests) {
    probe.listDistros = wslListerForTests;
  }
  return probe;
}
async function deriveWorkspaceFromId(context, projectById, relativeGraphPath) {
  const workspaceId = context.workspaceId;
  if (!workspaceId) return null;
  const workspacePath = parseWorkspaceIdPath(workspaceId);
  if (!workspacePath) return null;
  const repoId = workspaceId.slice(0, workspaceId.indexOf("::"));
  const project = projectById.get(repoId);
  const resolved = await resolveWorkspaceIdFsPath(
    workspaceId,
    project?.hostId ?? null,
    relativeGraphPath,
    wslProbeOptions()
  );
  if (!resolved) return null;
  const fallbackName = workspacePath.split("/").filter((segment) => segment.length > 0).pop() || "workspace";
  const name = context.displayName || fallbackName;
  const projectName = project?.name ?? null;
  const hostId = project?.hostId && project.hostId.length > 0 ? project.hostId : `runtime:wsl%3A${encodeURIComponent(resolved.distro)}`;
  return {
    id: workspaceId,
    name,
    displayLabel: formatWorkspaceLabel(projectName, name),
    project: projectName,
    projectId: project ? repoId : null,
    projectPath: null,
    projectHostId: null,
    path: resolved.workspacePath,
    hostId,
    branch: context.branch ?? null,
    idDerived: true,
    resolvedFsPath: resolved.fsPath,
    derivedHasGraph: resolved.hasGraph
  };
}
function isUnlistedRemoteFocus(listing) {
  const context = listing.context;
  if (!context) return false;
  if (context.workspaceId) return findListedWorkspace(listing, context.workspaceId) === void 0;
  return listing.workspaces.length === 0 && context.displayName.length > 0;
}
function concreteWorkspaceId(workspaceId) {
  if (!workspaceId || workspaceId === NO_WORKSPACE_ID) return void 0;
  return workspaceId;
}
function isWindowsWorkspacePath(workspacePath) {
  return /^[a-zA-Z]:[\\/]/.test(workspacePath) || workspacePath.startsWith("\\\\") || workspacePath.startsWith("//");
}
function normalizedWorkspacePath(workspacePath) {
  if (isWindowsWorkspacePath(workspacePath)) {
    return workspacePath.replace(/\//g, "\\").replace(/\\+$/g, "").toLowerCase();
  }
  return workspacePath.split("/").filter((segment) => segment.length > 0).join("/");
}
function workspaceMatchesId(workspace, workspaceId) {
  if (workspace.id === workspaceId) return true;
  const separator = workspaceId.indexOf("::");
  if (separator <= 0) return false;
  const repoId = workspaceId.slice(0, separator);
  const requestedPath = normalizedWorkspacePath(workspaceId.slice(separator + 2));
  if (!repoId || !requestedPath || workspace.projectId !== repoId) return false;
  return normalizedWorkspacePath(workspace.path) === requestedPath;
}
function findListedWorkspace(listing, workspaceId) {
  const byId = listing.workspaces.find((workspace) => workspace.id === workspaceId);
  if (byId) return byId;
  return listing.workspaces.find((workspace) => workspaceMatchesId(workspace, workspaceId));
}
function nonEmptyProjectHostId(workspaceId, listing) {
  const separator = workspaceId.indexOf("::");
  if (separator <= 0) return null;
  const hostId = listing.projectHostByRepoId.get(workspaceId.slice(0, separator));
  if (typeof hostId !== "string" || hostId.length === 0) return null;
  return hostId;
}
function hasHostPrefix(workspaceId, prefix) {
  const decoded = decodeHostId2(workspaceId);
  return workspaceId.startsWith(prefix) || decoded.startsWith(prefix);
}
function isRemoteUnlistedWorkspace(workspaceId, listing) {
  if (hasHostPrefix(workspaceId, "ssh:") || hasHostPrefix(workspaceId, "runtime:")) return true;
  const hostId = nonEmptyProjectHostId(workspaceId, listing);
  if (hostId && hostId !== "local" && decodeHostId2(hostId) !== "local") return true;
  if (!hostId) {
    return workerPlatform() === "win32" && parseWorkspaceIdPath(workspaceId) !== null;
  }
  return false;
}
function unlistedWorkspaceError(workspaceId, listing) {
  if (workspaceId === listing.context?.workspaceId) return UNLISTED_RUNTIME_ERROR;
  if (isRemoteUnlistedWorkspace(workspaceId, listing)) {
    return `Workspace ${workspaceId} is in a remote runtime (WSL or SSH) that this worker cannot reach.`;
  }
  return `Workspace ${workspaceId} is not open in this Orca window.`;
}
function unlistedWorkspaceIndex(workspaceId, listing) {
  const focused = workspaceId === listing.context?.workspaceId;
  return new GraphIndex(null, null, {
    workspaceId,
    workspaceName: focused ? listing.context?.displayName || workspaceId : workspaceId,
    graphPath: null,
    error: unlistedWorkspaceError(workspaceId, listing)
  });
}
function remoteHostError(hostId) {
  const decoded = decodeHostId2(hostId ?? "");
  if ((hostId ?? "").startsWith("ssh:") || decoded.startsWith("ssh:")) {
    return "This workspace is on an SSH remote host, so its files are not reachable from this worker and graphify cannot run here.";
  }
  if (decoded.startsWith("runtime:wsl:")) {
    return "This workspace runs in a WSL runtime this worker cannot read, so graphify cannot run here.";
  }
  return "This workspace is on a remote runtime this worker cannot reach, so graphify cannot run here.";
}
function decodeHostId2(hostId) {
  try {
    return decodeURIComponent(hostId);
  } catch {
    return hostId;
  }
}
function missingWorkspaceIndex(workspaceId, listing) {
  if (isUnlistedRemoteFocus(listing) && listing.context) {
    return new GraphIndex(null, null, {
      workspaceId: workspaceId || listing.context.workspaceId || NO_WORKSPACE_ID,
      workspaceName: listing.context.displayName || "Remote workspace",
      graphPath: null,
      error: UNLISTED_RUNTIME_ERROR
    });
  }
  return new GraphIndex(null, null, {
    workspaceId: workspaceId || NO_WORKSPACE_ID,
    workspaceName: "No workspace",
    graphPath: null,
    error: NO_WORKSPACE_ERROR
  });
}
function unreachableIndex(workspace) {
  return new GraphIndex(null, null, {
    workspaceId: workspace.id,
    workspaceName: workspace.displayLabel,
    graphPath: null,
    error: remoteHostError(workspace.hostId)
  });
}
function scanCommand(mode) {
  return mode === "extract" ? "graphify extract . --code-only" : "graphify update .";
}
async function focusedWorkspace(orca, contextOverride) {
  const listing = await listedWorkspaces(orca, contextOverride);
  return { workspace: listing.focused, context: listing.context };
}
function resolveDiskGraphDir(workspace, relativeGraphPath) {
  if (workspace.idDerived) {
    return workspace.resolvedFsPath ?? null;
  }
  const workspaceFs = resolveWorkspaceFsPath(workspace.path, workspace.hostId);
  if (workspaceFs && fs6.existsSync(resolveGraphFilePath(workspaceFs, relativeGraphPath))) {
    return workspaceFs;
  }
  if (workspace.projectPath && workspace.projectPath !== workspace.path) {
    const projectFs = resolveWorkspaceFsPath(workspace.projectPath, workspace.projectHostId);
    if (projectFs && projectFs !== workspaceFs && fs6.existsSync(resolveGraphFilePath(projectFs, relativeGraphPath))) {
      return projectFs;
    }
  }
  return workspaceFs;
}
function loadDiskIndex(workspace, relativeGraphPath) {
  const graphDir = resolveDiskGraphDir(workspace, relativeGraphPath);
  const index = graphDir ? GraphIndex.fromDirectory(graphDir, workspace.id, workspace.displayLabel, relativeGraphPath) : unreachableIndex(workspace);
  return {
    index,
    source: "disk",
    workspacePath: workspace.path,
    graphDir,
    relativeGraphPath
  };
}
function remember(workspaceId, entry) {
  cache.set(workspaceId, entry);
  return entry.index;
}
async function loadDerivedIndex(workspace, relativeGraphPath) {
  const graphDir = workspace.resolvedFsPath ?? null;
  const graphPath = graphDir ? resolveGraphFilePath(graphDir, relativeGraphPath) : null;
  if (!graphDir || !graphPath) {
    return {
      index: unreachableIndex(workspace),
      source: "disk",
      workspacePath: workspace.path,
      graphDir,
      relativeGraphPath
    };
  }
  try {
    const rawGraphText = await fs6.promises.readFile(graphPath, "utf8");
    const analysisPath = path7.join(path7.dirname(graphPath), ".graphify_analysis.json");
    let rawAnalysisText = null;
    try {
      rawAnalysisText = await fs6.promises.readFile(analysisPath, "utf8");
    } catch {
      rawAnalysisText = null;
    }
    return {
      index: GraphIndex.fromRawText(rawGraphText, rawAnalysisText, {
        workspaceId: workspace.id,
        workspaceName: workspace.displayLabel,
        graphPath,
        headCommit: null
      }),
      source: "disk",
      workspacePath: workspace.path,
      graphDir,
      relativeGraphPath
    };
  } catch (error) {
    const missing = error.code === "ENOENT";
    return {
      index: new GraphIndex(null, null, {
        workspaceId: workspace.id,
        workspaceName: workspace.displayLabel,
        graphPath,
        error: missing ? missingGraphError(relativeGraphPath) : `Unable to read ${relativeGraphPath}: ${error instanceof Error ? error.message : String(error)}`
      }),
      source: "disk",
      workspacePath: workspace.path,
      graphDir,
      relativeGraphPath
    };
  }
}
async function ensureDiskIndex(orca, workspace) {
  const relativeGraphPath = await readGraphPath(orca);
  if (workspace.idDerived) {
    if (!workspace.derivedHasGraph) {
      cache.delete(workspace.id);
      return (await loadDerivedIndex(workspace, relativeGraphPath)).index;
    }
    const graphDir2 = workspace.resolvedFsPath ?? null;
    if (graphDir2) {
      watchGraphFile(orca, workspace.id, graphDir2, relativeGraphPath, true);
    }
    const existing2 = cache.get(workspace.id);
    if (existing2 && existing2.source === "disk" && existing2.workspacePath === workspace.path && existing2.graphDir === graphDir2 && existing2.relativeGraphPath === relativeGraphPath) {
      return existing2.index;
    }
    return remember(workspace.id, await loadDerivedIndex(workspace, relativeGraphPath));
  }
  const graphDir = resolveDiskGraphDir(workspace, relativeGraphPath);
  if (graphDir) {
    watchGraphFile(orca, workspace.id, graphDir, relativeGraphPath);
  }
  const existing = cache.get(workspace.id);
  if (existing && existing.source === "disk" && existing.workspacePath === workspace.path && existing.graphDir === graphDir && existing.relativeGraphPath === relativeGraphPath) {
    return existing.index;
  }
  const entry = loadDiskIndex(workspace, relativeGraphPath);
  return remember(workspace.id, entry);
}
async function resolveIndex(orca, workspaceId) {
  const requestedId = concreteWorkspaceId(workspaceId);
  if (requestedId) {
    const cached = cache.get(requestedId);
    if (cached?.source === "document") return cached.index;
    const listing2 = await listedWorkspaces(orca);
    const match = findListedWorkspace(listing2, requestedId);
    if (match) return ensureDiskIndex(orca, match);
    if (cached) return cached.index;
    return unlistedWorkspaceIndex(requestedId, listing2);
  }
  const documentEntry = [...cache.values()].find((entry) => entry.source === "document");
  const listing = await listedWorkspaces(orca);
  if (listing.workspaces.length === 0 && documentEntry) return documentEntry.index;
  if (!listing.focused) return missingWorkspaceIndex(void 0, listing);
  return ensureDiskIndex(orca, listing.focused);
}
async function summarize(orca, input) {
  const filter = input.language || input.folder ? { language: input.language, folder: input.folder } : void 0;
  if (typeof input.rawGraphText === "string") {
    const { workspaces } = await listedWorkspaces(orca).catch(() => ({
      workspaces: [],
      focused: null,
      context: null
    }));
    const match = input.workspaceId ? workspaces.find((workspace) => workspace.id === input.workspaceId) : void 0;
    const workspaceId = input.workspaceId || match?.id || "document";
    const index2 = GraphIndex.fromRawText(input.rawGraphText, input.rawAnalysisText ?? null, {
      workspaceId,
      workspaceName: match?.displayLabel || "Graph document",
      graphPath: null,
      headCommit: null
    });
    remember(workspaceId, {
      index: index2,
      source: "document",
      workspacePath: match?.path ?? null,
      graphDir: null,
      relativeGraphPath: await readGraphPath(orca)
    });
    return index2.getSummary(filter);
  }
  const index = await resolveIndex(orca, input.workspaceId);
  return index.getSummary(filter);
}
async function listWorkspaceInfos(orca) {
  const relativeGraphPath = await readGraphPath(orca);
  const { workspaces } = await listedWorkspaces(orca);
  return workspaces.map((workspace) => {
    const workspaceFs = workspace.idDerived ? workspace.resolvedFsPath ?? null : resolveWorkspaceFsPath(workspace.path, workspace.hostId);
    const projectFs = !workspace.idDerived && workspace.projectPath && workspace.projectPath !== workspace.path ? resolveWorkspaceFsPath(workspace.projectPath, workspace.projectHostId) : null;
    const listedHasGraph = workspaceFs != null && fs6.existsSync(resolveGraphFilePath(workspaceFs, relativeGraphPath)) || projectFs != null && fs6.existsSync(resolveGraphFilePath(projectFs, relativeGraphPath));
    const hasGraph = workspace.idDerived ? Boolean(workspace.derivedHasGraph) : listedHasGraph;
    return {
      id: workspace.id,
      name: workspace.displayLabel,
      path: workspace.path,
      branch: workspace.branch,
      hasGraph
    };
  });
}
async function reloadWorkspace(orca, workspaceId) {
  const requestedId = concreteWorkspaceId(workspaceId);
  const listing = await listedWorkspaces(orca);
  const target = requestedId ? findListedWorkspace(listing, requestedId) : listing.focused;
  if (!target) {
    const cached = requestedId ? cache.get(requestedId) : void 0;
    if (cached) return cached.index.getSummary();
    if (requestedId) return unlistedWorkspaceIndex(requestedId, listing).getSummary();
    return missingWorkspaceIndex(void 0, listing).getSummary();
  }
  cache.delete(target.id);
  const index = await ensureDiskIndex(orca, target);
  const summary = index.getSummary();
  if (!lastFocusedWorkspaceId || target.id === lastFocusedWorkspaceId) {
    publish(orca, summary);
    await updateStatusBar(orca, summary);
  }
  return summary;
}
async function reloadFocused(orca) {
  const { workspace, context } = await focusedWorkspace(orca);
  if (!workspace) {
    const contextId = context?.workspaceId;
    if (contextId) {
      followUnlistedFocus(orca, contextId, false);
      await updateStatusBar(orca, null);
      return null;
    }
    lastFocusedWorkspaceId = null;
    await updateStatusBar(orca, null);
    return null;
  }
  lastFocusedWorkspaceId = workspace.id;
  lastFocusUnlisted = false;
  return reloadWorkspace(orca, workspace.id);
}
async function syncGraph(orca, input) {
  const mode = input.mode === "extract" ? "extract" : "update";
  const requestedId = concreteWorkspaceId(input.workspaceId);
  const listing = await listedWorkspaces(orca);
  const target = requestedId ? findListedWorkspace(listing, requestedId) : listing.focused;
  if (!target) {
    return {
      ok: false,
      mode,
      durationMs: 0,
      command: scanCommand(mode),
      error: requestedId ? unlistedWorkspaceError(requestedId, listing) : isUnlistedRemoteFocus(listing) ? UNLISTED_RUNTIME_ERROR : NO_WORKSPACE_SCAN_ERROR
    };
  }
  const distro = wslDistroOf(target, workerPlatform());
  if (distro && target.resolvedFsPath) {
    const relativeGraphPath2 = await readGraphPath(orca);
    orca.log(`Running graphify ${mode} in WSL ${distro}:${target.path}`);
    const fsGraphFile = resolveGraphFilePath(target.resolvedFsPath, relativeGraphPath2);
    const result2 = await runGraphifyInWsl(distro, target.path, fsGraphFile, mode);
    if (!result2.ok) return result2;
    return { ...result2, summary: await reloadAfterSync(orca, { ...target, derivedHasGraph: true }) };
  }
  if (target.idDerived) {
    return {
      ok: false,
      mode,
      durationMs: 0,
      command: scanCommand(mode),
      error: remoteHostError(target.hostId)
    };
  }
  const relativeGraphPath = await readGraphPath(orca);
  const graphDir = resolveDiskGraphDir(target, relativeGraphPath);
  if (!graphDir) {
    return {
      ok: false,
      mode,
      durationMs: 0,
      command: scanCommand(mode),
      error: remoteHostError(target.hostId)
    };
  }
  orca.log(`Running graphify ${mode} in ${graphDir}`);
  const result = await runGraphifySync(graphDir, mode, relativeGraphPath);
  if (!result.ok) {
    return result;
  }
  return { ...result, summary: await reloadAfterSync(orca, target) };
}
async function reloadAfterSync(orca, target) {
  cache.delete(target.id);
  const index = await ensureDiskIndex(orca, target);
  const summary = index.getSummary();
  if (!lastFocusedWorkspaceId || target.id === lastFocusedWorkspaceId) {
    publish(orca, summary);
    await updateStatusBar(orca, summary);
  }
  return summary;
}
var unmatchedHostIds = /* @__PURE__ */ new Set();
async function orcaCliScope(orca, workspaceId) {
  const requestedId = concreteWorkspaceId(workspaceId);
  const listing = await listedWorkspaces(orca);
  const workspace = requestedId ? findListedWorkspace(listing, requestedId) : listing.focused;
  const distro = wslDistroOf(workspace, workerPlatform());
  if (!workspace) return null;
  if (!distro) {
    const hostId = workspace.hostId;
    if (workspace.idDerived && hostId && !unmatchedHostIds.has(hostId)) {
      unmatchedHostIds.add(hostId);
      orca.log(`Workspace host id is not a known WSL runtime, Orca CLI fallback skipped: ${hostId}`);
    }
    return null;
  }
  const environment = await orcaWslEnvironment(distro).catch((error) => {
    orca.log(`Orca CLI host list failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  });
  if (!environment) {
    orca.log(`No Orca environment found for WSL distro ${distro}, Orca CLI fallback skipped`);
    return null;
  }
  return { environment: ["--environment", environment], worktree: ["--worktree", `id:${workspace.id}`] };
}
async function listCliChatTargets(orca, scope) {
  const list = (kind) => orcaCliJson([kind, "list", ...scope.worktree, ...scope.environment]).catch((error) => {
    orca.log(`Orca CLI ${kind} list failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  });
  const [agents, terminals] = await Promise.all([
    list("agent"),
    list("terminal")
  ]);
  return cliChatTargets(agents?.agents ?? [], terminals?.terminals ?? []);
}
async function openEditor(orca, input) {
  const sourceFile = input?.sourceFile ?? "";
  const listing = await listedWorkspaces(orca);
  const requestedId = concreteWorkspaceId(input?.workspaceId);
  const workspace = requestedId ? findListedWorkspace(listing, requestedId) ?? null : listing.focused;
  if (!workspace) {
    return {
      opened: false,
      note: requestedId ? unlistedWorkspaceError(requestedId, listing) : "No workspace is open"
    };
  }
  const safe = resolveSafeWorkspaceFile(workspace.path, sourceFile);
  if (!safe) {
    return { opened: false, note: "Blocked path outside workspace" };
  }
  await orca.host.call("editor.open", { workspaceId: workspace.id, path: sourceFile });
  const line = input?.line;
  return {
    opened: true,
    copiedLocation: line ? `${sourceFile}:L${line}` : void 0,
    note: line ? `Opened ${sourceFile} (jump to L${line})` : void 0
  };
}
function watchGraphFile(orca, workspaceId, graphDir, relativeGraphPath, skipExistsCheck = false) {
  const target = resolveGraphFilePath(graphDir, relativeGraphPath);
  const dir = path7.dirname(target);
  const fileName = path7.basename(target);
  if (watchedDirs.has(dir)) return;
  if (!skipExistsCheck && !fs6.existsSync(dir)) return;
  try {
    const watcher = fs6.watch(dir, (_event, filename) => {
      if (filename && filename !== fileName && filename !== ".graphify_analysis.json") return;
      scheduleReload(orca, workspaceId);
    });
    watchers.push(watcher);
    watchedDirs.add(dir);
  } catch (error) {
    orca.log(
      `Graph watch failed for ${dir}: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}
function scheduleReload(orca, workspaceId) {
  const token = generation;
  const pending = debounceTimers.get(workspaceId);
  if (pending) clearTimeout(pending);
  debounceTimers.set(
    workspaceId,
    setTimeout(() => {
      debounceTimers.delete(workspaceId);
      if (token !== generation || activeOrca !== orca) return;
      void reloadWorkspace(orca, workspaceId).catch((error) => {
        orca.log(`Graph reload failed: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, WATCH_DEBOUNCE_MS)
  );
}
async function syncFocusedWorkspace(orca, token, contextOverride, forcePublish = false) {
  try {
    const { workspace, context } = await focusedWorkspace(orca, contextOverride);
    if (token !== generation) return;
    if (!workspace) {
      const contextId = context?.workspaceId;
      if (contextId) {
        if (followUnlistedFocus(orca, contextId, forcePublish)) {
          await updateStatusBar(orca, null);
        }
        return;
      }
      if (forcePublish || lastFocusedWorkspaceId !== null) {
        lastFocusedWorkspaceId = null;
        await updateStatusBar(orca, null);
      }
      return;
    }
    if (!forcePublish && lastFocusedWorkspaceId === workspace.id && !lastFocusUnlisted) {
      return;
    }
    lastFocusedWorkspaceId = workspace.id;
    lastFocusUnlisted = false;
    const index = await ensureDiskIndex(orca, workspace);
    if (token !== generation) return;
    const summary = index.getSummary();
    publish(orca, summary);
    await updateStatusBar(orca, summary);
  } catch (error) {
    orca.log(`Workspace sync failed: ${error instanceof Error ? error.message : String(error)}`);
    if (token === generation) await updateStatusBar(orca, null);
  }
}
function publish(orca, summary) {
  orca.panels.post("graph.updated", {
    type: "graph.updated",
    workspaceId: summary.workspaceId
  });
}
function followUnlistedFocus(orca, contextId, forcePublish) {
  if (!forcePublish && lastFocusedWorkspaceId === contextId) return false;
  lastFocusedWorkspaceId = contextId;
  lastFocusUnlisted = true;
  orca.panels.post("graph.updated", { type: "graph.updated", workspaceId: contextId });
  return true;
}
async function resolveWorkspaceId(orca, workspaceId) {
  const requestedId = concreteWorkspaceId(workspaceId);
  if (requestedId) return requestedId;
  const { workspace } = await focusedWorkspace(orca);
  return workspace?.id;
}
async function listChatTargets(orca, workspaceId) {
  const scope = await orcaCliScope(orca, workspaceId);
  return scope ? listCliChatTargets(orca, scope) : listHostChatTargets(orca, workspaceId);
}
async function listHostChatTargets(orca, workspaceId) {
  const resolvedId = await resolveWorkspaceId(orca, workspaceId);
  let agents = [];
  try {
    const listed = await orca.host.call("agents.list", resolvedId ? { workspaceId: resolvedId } : {});
    agents = listed.agents ?? [];
  } catch {
    agents = [];
  }
  let terminals = [];
  if (resolvedId) {
    try {
      const listed = await orca.host.call("terminal.list", { workspaceId: resolvedId });
      terminals = listed.terminals ?? [];
    } catch {
      terminals = [];
    }
  }
  const ordered = agents.map((agent, index) => ({ agent, index })).sort((a, b) => Number(a.agent.state === "done") - Number(b.agent.state === "done") || a.index - b.index);
  const targets = [];
  const seen = /* @__PURE__ */ new Set();
  for (const { agent } of ordered) {
    if (!agent.terminalId || seen.has(agent.terminalId)) continue;
    seen.add(agent.terminalId);
    const name = agent.agent || "agent";
    targets.push({
      id: agent.terminalId,
      label: `${name} (${agent.title || agent.state})`,
      kind: "agent",
      agent: agent.agent,
      state: agent.state
    });
  }
  for (const terminal of terminals) {
    if (!terminal.id || seen.has(terminal.id)) continue;
    seen.add(terminal.id);
    targets.push({
      id: terminal.id,
      label: terminal.title || terminal.id,
      kind: "terminal"
    });
  }
  return targets;
}
async function sendChat(orca, input) {
  const request = input ?? { text: "" };
  const scope = await orcaCliScope(orca, request.workspaceId);
  const targets = scope ? await listCliChatTargets(orca, scope) : await listHostChatTargets(orca, request.workspaceId);
  const target = request.targetId ? targets.find((item) => item.id === request.targetId) : targets[0];
  if (!target) {
    return {
      ok: false,
      delivery: "terminal",
      error: request.targetId ? `Unknown target: ${request.targetId}` : "No chat target available"
    };
  }
  if (scope) return sendCliChat(scope, target, request.text, Boolean(request.enter));
  try {
    const res = await orca.host.call("terminal.sendText", {
      terminalId: target.id,
      text: request.text,
      enter: Boolean(request.enter)
    });
    return { ok: Boolean(res?.accepted), delivery: "terminal", targetLabel: target.label };
  } catch (error) {
    return {
      ok: false,
      delivery: "terminal",
      targetLabel: target.label,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
async function launchAgent(orca, input) {
  const agent = input?.agent ?? "";
  if (!LAUNCHABLE_AGENTS.has(agent)) {
    return { ok: false, error: `Unknown agent: ${agent || "missing"}` };
  }
  const scope = await orcaCliScope(orca, input?.workspaceId);
  if (scope) {
    try {
      const args = ["agent", "launch", "--agent", agent, ...scope.worktree, `--prompt=${input?.prompt ?? ""}`];
      const result = await orcaCliJson(
        [...args, ...scope.environment],
        6e4
      );
      orca.log(`Agent launched as ${result?.outcome?.kind ?? "unknown"}: ${result?.receipt?.detail ?? "no detail"}`);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
  const workspaceId = await resolveWorkspaceId(orca, input?.workspaceId);
  if (!workspaceId) {
    return { ok: false, error: "No workspace is open" };
  }
  try {
    const res = await orca.host.call("agent.launch", {
      workspaceId,
      agent,
      prompt: input?.prompt ?? ""
    });
    return { ok: true, terminalId: res.terminalId };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
function postNavigate(orca, input) {
  const payload = sanitizeNavPayload(input);
  if (!payload) return { ok: false };
  orca.panels.post("graph.navigate", { type: "graph.navigate", payload });
  return { ok: true };
}
function startNavWatch(orca) {
  const dir = path7.dirname(NAV_BRIDGE_FILE);
  const base = path7.basename(NAV_BRIDGE_FILE);
  try {
    const current = readNavSignal();
    if (current && current.ts > lastNavTs) lastNavTs = current.ts;
    const watcher = fs6.watch(dir, (_event, filename) => {
      if (filename && filename !== base && !String(filename).endsWith(base)) return;
      forwardNavSignal(orca);
    });
    watcher.on("error", () => {
      try {
        watcher.close();
      } catch {
      }
    });
    watchers.push(watcher);
  } catch (error) {
    orca.log(`Nav bridge watch failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
function forwardNavSignal(orca) {
  if (activeOrca !== orca) return;
  try {
    const signal = readNavSignal();
    if (!signal || signal.ts <= lastNavTs) return;
    lastNavTs = signal.ts;
    const payload = sanitizeNavPayload(signal.payload);
    if (!payload) return;
    orca.panels.post("graph.navigate", { type: "graph.navigate", payload });
  } catch (error) {
    orca.log(`Nav bridge read failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
async function updateStatusBar(orca, summary) {
  let text = "Graphify";
  let tone = "neutral";
  let tooltip = "Open Graphify Studio";
  if (!summary || !summary.loaded) {
    tone = "neutral";
    tooltip = summary?.error || "No graph loaded";
  } else if (summary.freshness.isStale) {
    tone = "warning";
    text = "Graphify stale";
    tooltip = "Graph is behind HEAD";
  } else {
    tone = "success";
    tooltip = "Graph is up to date";
  }
  await orca.host.call("statusBar.update", {
    id: "graphify-status",
    text,
    tone,
    tooltip
  });
}
export {
  __setWslProbeForTests,
  deactivate,
  activate as default
};
//# sourceMappingURL=worker.mjs.map
